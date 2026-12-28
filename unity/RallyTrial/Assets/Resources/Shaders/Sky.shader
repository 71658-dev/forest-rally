Shader "Rally/Sky"
{
    SubShader
    {
        Tags { "Queue"="Geometry+450" "RenderType"="Background" "Rally"="Sky" }
        Pass
        {
            Cull Off ZWrite Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            Texture2D _SkyTex; SamplerState sampler_SkyTex;
            struct v2f { float4 pos : SV_POSITION; float3 d : TEXCOORD0; };
            v2f vert(float4 p : POSITION) { v2f o; o.d=turn(p.xyz); o.pos=mul(UNITY_MATRIX_VP,float4(p.xyz+_WorldSpaceCameraPos,1.)); return o; }
            float4 frag(v2f i) : SV_Target
            {
                float3 k=normalize(i.d); float az=atan2(k.x,-k.z)-atan2(_Sun.x,-_Sun.z), v=.5-asin(clamp(k.y,-1.,1.))/PI_; float3 c=_SkyTex.SampleLevel(sampler_SkyTex,float2(.5+az/6.2831853,1.-min(v,.518)/.529),0.).rgb; c=pow(c,1.6); c=c/(1.-c*.86)*.62*float3(1.08,.99,.92);
                float m=max(dot(k,_Sun),0.); c+=_SunC/4.8*(pow(m,2600.)*14.+pow(m,90.)*.30+pow(m,9.)*.06); c=lerp(c,_FogC,smoothstep(.13,-.015,k.y)*.86); return float4(tone(c),1.);
            }
            ENDCG
        }
    }
}
