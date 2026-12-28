Shader "Rally/Hills"
{
    Properties { _MainTex ("Colour", 2D) = "white" {} }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "Rally"="Sky" }
        Pass
        {
            Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            Texture2D _MainTex; SamplerState sampler_MainTex;
            struct v2f { float4 pos : SV_POSITION; float3 d : TEXCOORD0; float2 k : TEXCOORD1; };
            v2f vert(float4 p : POSITION,float2 t : TEXCOORD0) { v2f o; o.d=turn(p.xyz); o.k=t; o.pos=mul(UNITY_MATRIX_VP,float4(p.xyz+_WorldSpaceCameraPos,1.)); return o; }
            float4 frag(v2f i) : SV_Target
            {
                float4 c=_MainTex.Sample(sampler_MainTex,float2(i.k.x*6.+.35,i.k.y)); if(c.a<.01) discard; float w=pow(max(dot(normalize(i.d),_Sun),0.),3.);
                return float4(tone(lerp(c.rgb*float3(1.5,1.22,.92)*(1.-.45*w),_FogC*float3(.66,.80,1.02)*(1.+.35*w),clamp(.30+.35*w+.55*smoothstep(.75,.25,i.k.y),0.,1.))),c.a);
            }
            ENDCG
        }
    }
}
