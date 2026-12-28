// What all shaders of the trial share: light, shadows, haze and tone, as in smooth quality of the browser game.
// Everything is worked out in the coordinates of that game, where z runs the other way: turn() goes there and back.
#include "UnityCG.cginc"
#define turn(v) float3((v).x,(v).y,-(v).z)
static const float PI_=3.14159265, REC=.318309886;
float3 _Sun; float3 _SunC, _SkyC, _GroundC, _FogC; float4 _Haze; float _FogD, _Now; // _Sun: towards the sun; _SunC: its light
float3 _EnvM, _EnvX, _EnvY, _EnvZ; // light from all around for hard things: mean and slopes
Texture2D<float> _ShNear, _ShFar, _ShCar; float4 _ShNearC, _ShFarC, _ShCarC; float3 _ShR, _ShU; // maps of how near to the sun the first thing is; middle and half size

float hash1(float2 p){ return frac(sin(dot(p,float2(12.99,78.23)))*43758.55); }

float4 four(Texture2D<float> m,float2 uv,float n,float d,out float2 f){ float2 p=uv*n-.5; f=frac(p); int2 i=clamp(int2(floor(p)),0,int(n)-2); return step(float4(m.Load(int3(i,0)),m.Load(int3(i+int2(1,0),0)),m.Load(int3(i+int2(0,1),0)),m.Load(int3(i+int2(1,1),0))),d.xxxx); }
float lit4(Texture2D<float> m,float2 uv,float n,float d){ float2 f; float4 s=four(m,uv,n,d,f); return lerp(lerp(s.x,s.y,f.x),lerp(s.z,s.w,f.x),f.y); }
float sunSeen(float3 w,float3 n){
  float2 q=float2(dot(w,_ShR),dot(w,_ShU)); float d=dot(w,_Sun); w+=n*.035; float2 a=(float2(dot(w,_ShR),dot(w,_ShU))-_ShNearC.xy)/_ShNearC.z, b=(q-_ShFarC.xy)/_ShFarC.zw, c=(q-_ShCarC.xy)/_ShCarC.z;
  float k=smoothstep(.86,.98,max(abs(a.x),abs(a.y))), s=1.;
  if(k<1.) s=lit4(_ShNear,a*.5+.5,1024.,d+.09);
  if(k>0.) s=lerp(s,max(abs(b.x),abs(b.y))<.99?_ShFar.Load(int3((b*.5+.5)*2048.,0))<=d+.6:1.,k);
  if(max(abs(c.x),abs(c.y))<.98&&s>0.) s=min(s,lit4(_ShCar,c*.5+.5,512.,d+.04));
  return s; }

float3 hemi(float3 n){ return lerp(_GroundC,_SkyC,n.y*.5+.5)*REC; }
float3 around(float3 n){ return max(0.,_EnvM+_EnvX*n.x+_EnvY*n.y+_EnvZ*n.z); }

float3 tone(float3 c){ // ACES, then calmer greens, slightly cool shade and warm light
  c*=1.06*.98/.6; c=float3(dot(c,float3(.59719,.35458,.04823)),dot(c,float3(.07600,.90834,.01566)),dot(c,float3(.02840,.13383,.83777)));
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  c=saturate(float3(dot(c,float3(1.60475,-.53108,-.07367)),dot(c,float3(-.10208,1.10813,-.00605)),dot(c,float3(-.00327,-.07276,1.07602))));
  c.g-=.20*max(0.,c.g-max(c.r,c.b)); float l=dot(c,float3(.2126,.7152,.0722)); c=lerp(l.xxx,c,.93); c*=lerp(float3(.95,1.,1.07),float3(1.03,1.,.965),smoothstep(0.,.45,l)); return saturate(c); }
float3 finish(float3 c,float3 w){ // w: the place in the world. Haze is thicker low over the ground, and tinted by the sun when looking towards it.
  float3 v=w-turn(_WorldSpaceCameraPos); float z=dot(v,turn(-UNITY_MATRIX_V[2].xyz)), l=length(v), s=pow(max(dot(v/max(l,.01),_Sun),0.),4.);
  float f=1.-exp(-_FogD*_FogD*z*z)*exp(-_Haze.w*(1.+1.4*s)*max(0.,l-12.)*exp(-max(0.,v.y)*.09));
  return tone(lerp(c,lerp(_FogC,_Haze.rgb,s*.75),f)); }
float cover(float a,float limit){ return smoothstep(limit,limit+max(fwidth(a),1e-4),a); } // share of the point that a leaf covers
