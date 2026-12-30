declare module 'gltf-validator' { const v: { validateBytes(b: Uint8Array, o?: object): Promise<{ issues: { messages: { severity: number; message: string }[] } }> }; export default v; }
