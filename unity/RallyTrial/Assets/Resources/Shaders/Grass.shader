// Short grass: patches of real blades around the camera (grass() of src/plants.js). The matrix of each copy holds plain numbers:
// row 0: place and turn; row 1: height, dryness, density, chance; row 2: slope of the ground.
Shader "Rally/Grass"
{
    SubShader
    {
        Tags { "Queue"="Geometry+50" "RenderType"="Opaque" "Rally"="Grass" }
        Pass
        {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #pragma multi_compile_instancing
            #include "Rally.cginc"
            struct appdata { float4 p : POSITION; float4 b : TEXCOORD0; float4 c : TEXCOORD1; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct v2f { float4 pos : SV_POSITION; float3 w : TEXCOORD0; float3 n : TEXCOORD1; float4 c : TEXCOORD2; };
            v2f vert(appdata v)
            {
                UNITY_SETUP_INSTANCE_ID(v); v2f o; float4 iP=unity_ObjectToWorld[0], iS=unity_ObjectToWorld[1]; float2 iN=unity_ObjectToWorld[2].xy; float4 aB=v.b, aC=v.c; const float3 uR=float3(5.,22.,.5769); float3 cam=turn(_WorldSpaceCameraPos);
                float cy=cos(iP.w), sy=sin(iP.w), t=v.p.y; float3 bn=float3(cy*aB.x+sy*aB.y,0.,-sy*aB.x+cy*aB.y), rt=float3(cy*v.p.x+sy*v.p.z,0.,-sy*v.p.x+cy*v.p.z), wp=iP.xyz+rt; wp.y+=dot(iN,rt.xz); float ds=distance(cam,wp);
                float keep=step(aC.x,iS.z)*(1.-smoothstep(uR.y*.55,uR.y*.97,ds+aC.w*4.-2.))*lerp(1.,1.-smoothstep(uR.x*.62,uR.x*.95,ds),step(uR.z,aC.x)), h=aB.w*iS.x*keep, wd=aB.z*(1.+ds*.17)*step(.02,keep); float3 side=normalize(cross(float3(0.,1.,0.),bn));
                float2 wind=float2(sin(_Now*2.1+wp.x*.9+wp.z*.4),cos(_Now*1.7+wp.z*.8))*.10; float3 p=wp+side*wd+float3(0.,h*t*(1.-aC.z*.28*t),0.)+float3(bn.x+wind.x,0.,bn.z+wind.y)*h*aC.z*t*t*.75; p.y-=.012;
                float dry=clamp(iS.y+(aC.y-.5)*.75,0.,1.); float3 c=lerp(lerp(float3(.165,.185,.055),float3(.285,.285,.100),aC.w),lerp(float3(.34,.265,.120),float3(.52,.40,.200),aC.w),smoothstep(.30,.80,dry)); c*=.72+.55*aC.y; c=lerp(float3(.105,.092,.048),c,smoothstep(-.10,.55,t+.10));
                o.w=p; o.n=normalize(float3(-iN.x,1.,-iN.y)+bn*.38*(aC.w-.5)*2.); o.c=float4(c,t); o.pos=mul(UNITY_MATRIX_VP,float4(turn(p),1.)); return o;
            }
            float4 frag(v2f i) : SV_Target
            {
                float3 n=normalize(i.n); float t=i.c.w, b=pow(max(dot(normalize(i.w-turn(_WorldSpaceCameraPos)),_Sun),0.),2.);
                return float4(finish(i.c.rgb*(hemi(n)*(.85+.65*t)+_SunC*REC*saturate(dot(n,_Sun))*sunSeen(i.w,n)*(.45+.55*t)*(1.+1.1*b*t)),i.w),1.);
            }
            ENDCG
        }
    }
}
