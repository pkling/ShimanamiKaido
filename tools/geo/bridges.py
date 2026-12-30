"""Bridge frames. `mid` and `u` come from the OSM motorway carriageways, tower stations (metres along u
from mid) from OSM bridge_support nodes where mapped, otherwise from published spans centred on the
OSM shoreline crossing. Span lengths are the published ones (Honshu-Shikoku Bridge Expressway Co.).
z0/zm/z1: cycle deck elevation at A end, middle and B end. top: tower top above sea level."""
BRIDGES = [
 dict(id="innoshima", en="Innoshima Bridge", jp="因島大橋", kind="suspension", year=1983, mid=(7340.0,14089.3), u=(-.88861,-.45866), spans=(250,770,250), A=-694, off=0.0, width=26, z0=47, zm=52, z1=46, top=136, lower=True),
 dict(id="ikuchi", en="Ikuchi Bridge", jp="生口橋", kind="cable-stayed", year=1991, mid=(4652.9,8236.9), u=(-.72878,-.68474), spans=(150,490,150), A=-375, off=9.9, width=24.1, z0=34, zm=36, z1=31, top=127),
 dict(id="tatara", en="Tatara Bridge", jp="多々羅大橋", kind="cable-stayed", year=1999, mid=(-3305.7,3293.6), u=(-.976,-.21776), spans=(270,890,320), A=-788, off=13.4, width=30.6, z0=35, zm=40, z1=33, top=226),
 dict(id="omishima", en="Omishima Bridge", jp="大三島橋", kind="arch", year=1979, mid=(-4058.3,-1551.6), u=(-.78679,.61722), spans=(297,), A=-148.5, off=8.9, width=21, z0=36, zm=37, z1=36, top=62),
 dict(id="hakata", en="Hakata Bridge", jp="伯方橋", kind="girder", year=1988, mid=(-2160.2,-3709.2), u=(-.5827,-.81269), spans=(90,145,90), A=-182, off=-6.6, width=16, z0=28, zm=30, z1=31, top=31),
 dict(id="oshima", en="Oshima Bridge", jp="大島大橋", kind="suspension", year=1988, mid=(-2540.9,-4206.4), u=(-.61095,-.79167), spans=(140,560,140), A=-445, off=-5.7, width=16, z0=33, zm=37, z1=35, top=97),
 dict(id="kurushima1", en="First Kurushima-Kaikyo Bridge", jp="来島海峡第一大橋", kind="suspension", year=1999, mid=(-8101.0,-11561.5), u=(-.91152,-.41126), spans=(140,600,170), A=-459, off=-11.9, width=27, z0=45, zm=56, z1=65, top=149),
 dict(id="kurushima2", en="Second Kurushima-Kaikyo Bridge", jp="来島海峡第二大橋", kind="suspension", year=1999, mid=(-9233.9,-12077.4), u=(-.90987,-.4149), spans=(250,1020,245), A=-762, off=-11.8, width=27, z0=66, zm=72, z1=74, top=184),
 dict(id="kurushima3", en="Third Kurushima-Kaikyo Bridge", jp="来島海峡第三大橋", kind="suspension", year=1999, mid=(-10641.9,-12718.8), u=(-.90985,-.41493), spans=(260,1030,280), A=-764.5, off=-11.8, width=27, z0=74, zm=73, z1=66, top=184),
]
def frame(b):
    import numpy as np
    u = np.array(b["u"]); u = u / np.hypot(*u)
    L = sum(b["spans"])
    return np.array(b["mid"]), u, np.array([-u[1], u[0]]), b["A"], b["A"] + L
def deck(b, t):
    """Quadratic through (A,z0),(centre,zm),(B,z1)."""
    _, _, _, a, e = frame(b); q = (t - a) / (e - a); z0, zm, z1 = b["z0"], b["zm"], b["z1"]
    return z0 * (1 - q) * (1 - 2 * q) + 4 * zm * q * (1 - q) + z1 * q * (2 * q - 1)
