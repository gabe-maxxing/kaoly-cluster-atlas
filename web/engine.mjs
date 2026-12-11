/** The sole binary boundary. Copy a sparse packet into Wasm once per dataset. */
export async function analyse(wasm, packet) {
  const {instance} = await WebAssembly.instantiate(wasm);
  const api = instance.exports;
  if (packet.byteLength > api.capacity()) throw Error("Input exceeds the engine buffer");
  const input=api.input_ptr();
  new Uint8Array(api.memory.buffer,input,packet.length).set(packet);
  const ptr=api.analyse(packet.length);
  if (!ptr) throw Error("Invalid input packet");
  const values=new Float64Array(api.memory.buffer,ptr);
  let p=0; const n=values[p++],m=values[p++];
  const take=count=>{const out=Array.from(values.subarray(p,p+count));p+=count;return out;};
  const D=Array.from({length:n},()=>take(n));
  const unique=take(m);
  const fits=[1,2,3].map(k=>{
    const cost=values[p++],centers=take(k),labels=take(n);
    const counts=centers.map((_,j)=>labels.filter(c=>c===j).length);
    return {cost,centers,labels,counts};
  });
  return {D,unique,fits,n};
}
