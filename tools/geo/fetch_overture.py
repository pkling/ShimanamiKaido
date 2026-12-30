"""Download one Overture Maps layer clipped to the Shimanami bbox.

usage: fetch_overture.py <theme> <type> <out.parquet> [release]
Only row groups whose bbox statistics touch the area are transferred.
"""
import sys, os
from concurrent.futures import ThreadPoolExecutor
import urllib.request, xml.etree.ElementTree as ET
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.fs as pafs, pyarrow.compute as pc

BBOX = (132.93, 34.00, 133.32, 34.46)  # west, south, east, north
BUCKET = "overturemaps-us-west-2"

def keys(prefix):
    out, tok = [], ""
    while True:
        u = f"https://{BUCKET}.s3.amazonaws.com/?list-type=2&prefix={prefix}{tok}"
        r = ET.fromstring(urllib.request.urlopen(u, timeout=60).read())
        ns = {"s": r.tag.split("}")[0][1:]}
        out += [k.text for k in r.findall(".//s:Contents/s:Key", ns)]
        t = r.find("s:NextContinuationToken", ns)
        if t is None: return [k for k in out if k.endswith(".parquet")]
        from urllib.parse import quote
        tok = "&continuation-token=" + quote(t.text, safe="")

def main():
    theme, typ, out = sys.argv[1:4]
    rel = sys.argv[4] if len(sys.argv) > 4 else "2026-12-16.0"
    px = os.environ.get("HTTPS_PROXY")
    fs = pafs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": px} if px else {}))
    ks = keys(f"release/{rel}/theme={theme}/type={typ}/")
    w, s, e, n = BBOX
    def scan(k):
        f = pq.ParquetFile(fs.open_input_file(f"{BUCKET}/{k}"))
        names = {f.metadata.schema.column(i).path: i for i in range(f.metadata.num_columns)}
        hit = []
        for g in range(f.metadata.num_row_groups):
            rg = f.metadata.row_group(g)
            st = {c: rg.column(names["bbox." + c]).statistics for c in ("xmin", "xmax", "ymin", "ymax")}
            if st["xmin"].min <= e and st["xmax"].max >= w and st["ymin"].min <= n and st["ymax"].max >= s:
                hit.append(g)
        if not hit: return None
        t = f.read_row_groups(hit)
        b = t["bbox"].combine_chunks()
        fl = lambda c: pc.struct_field(b, c)
        m = pc.and_(pc.and_(pc.less_equal(fl("xmin"), e), pc.greater_equal(fl("xmax"), w)),
                    pc.and_(pc.less_equal(fl("ymin"), n), pc.greater_equal(fl("ymax"), s)))
        return t.filter(m)
    with ThreadPoolExecutor(16) as ex:
        parts = [t for t in ex.map(scan, ks) if t is not None and t.num_rows]
    t = pa.concat_tables(parts, promote_options="permissive")
    pq.write_table(t, out)
    print(theme, typ, t.num_rows)

if __name__ == "__main__":
    main()
