// Rocks, planks, boards, cloth, dead wood and ferns: a picture times the colour of each corner.
Shader "Rally/Solid"
{
    Properties { _MainTex ("Colour", 2D) = "white" {} [Enum(UnityEngine.Rendering.CullMode)] _Cull ("Cull", Float) = 2 _Env ("Light from all around", Float) = .95 }
    SubShader
    {
        Tags { "Queue"="Geometry" "RenderType"="Opaque" "Rally"="Solid" }
        Pass
        {
            Cull [_Cull] AlphaToMask On
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #pragma multi_compile_local PLAIN CUTOUT ROCK
            #include "Rally.cginc"
            Texture2D _MainTex; SamplerState sampler_MainTex; float _Env;
            #if defined(ROCK)
            Texture2DArray _A; SamplerState sampler_A;
            #endif
            struct appdata { float4 p : POSITION; float3 n : NORMAL; float2 t : TEXCOORD0; float4 c : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float3 w : TEXCOORD0; float3 n : TEXCOORD1; float2 t : TEXCOORD2; float3 c : TEXCOORD3; };
            v2f vert(appdata v) { v2f o; o.pos=UnityObjectToClipPos(v.p); o.w=turn(v.p.xyz); o.n=turn(v.n); o.t=v.t; o.c=v.c.rgb*v.c.rgb*4.; return o; }
            float4 frag(v2f i,float face : VFACE) : SV_Target
            {
                float4 k=_MainTex.Sample(sampler_MainTex,i.t); float3 c=k.rgb*i.c, n=normalize(i.n)*(face>0.?1.:-1.); float a=1.;
                #if defined(CUTOUT)
                a=cover(k.a,.4); if(a<=0.) discard;
                #elif defined(ROCK)
                float3 ms=_A.Sample(sampler_A,float3(i.w.xz*.55+i.w.y*.2,2.)).rgb, big=_A.SampleLevel(sampler_A,float3(i.w.xz*.09,2.),4.).rgb; c=lerp(dot(c,float3(.3,.6,.1)).xxx,c,.45); c=lerp(c,ms*float3(.50,.56,.20),.9*smoothstep(.62,.98,n.y+(ms.g-.32)*1.3+(big.g-.32)*1.6));
                #endif
                return float4(finish(c*(_SunC*REC*saturate(dot(n,_Sun))*sunSeen(i.w,n)+hemi(n)+around(n)*_Env),i.w),a);
            }
            ENDCG
        }
    }
}
