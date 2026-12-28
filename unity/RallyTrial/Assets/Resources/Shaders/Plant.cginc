// One upright card each, which turns to the viewer and shows the baked picture for that direction (plantMaterial() of src/plants.js).
struct Leafy { float4 p : POSITION; float4 c : TEXCOORD0; float4 s : TEXCOORD1; }; // p: foot of the plant; c: corner (-.5 to .5, 0 to 1), turn, tint; s: height, width, kind + 10 x dress
float4 _Atlas; float _Sway; // columns, rows, directions, plants in a row
void plant(Leafy v,float3 to,out float3 p,out float4 vT,out float vF,out float2 d,out float s)
{
    float3 at=turn(v.p.xyz); d=normalize(to.xz+float2(1e-5,0.)); float3 R=float3(d.y,0.,-d.x); float a=(atan2(d.x,d.y)-v.c.z)/6.2831853*_Atlas.z; a-=_Atlas.z*floor(a/_Atlas.z); float i0=floor(a), i1=i0+1.>=_Atlas.z?0.:i0+1.; vF=smoothstep(.3,.7,a-i0);
    s=v.s.z-10.*floor(v.s.z*.1+.001); float r=floor(s/_Atlas.w+.001), b=(s-r*_Atlas.w)*_Atlas.z; float2 q=float2(lerp(.012,.988,v.c.x+.5),lerp(.004,.996,v.c.y)); float y=1.-(r+1.-q.y)/_Atlas.y; vT=float4((b+i0+q.x)/_Atlas.x,y,(b+i1+q.x)/_Atlas.x,y);
    p=at+R*v.c.x*v.s.y+float3(0.,v.c.y*v.s.x,0.); if(_Sway>0.) p.xz+=float2(sin(_Now*1.9+at.x*.7+at.z*.4),cos(_Now*1.5+at.x*.5))*.045*v.c.y*v.c.y*v.s.x*1.6;
}
