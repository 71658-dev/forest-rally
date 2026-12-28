// Draws the maps for the shadows: how far towards the sun the first thing is. Stands in for the shaders of plants, solid things and the car.
Shader "Rally/Depth"
{
    Properties { _MainTex ("Colour", 2D) = "white" {} _Atlas ("Atlas", Vector) = (16,4,8,2) _Sway ("Sway", Float) = 0 }
    SubShader
    {
        Tags { "Rally"="Plant" }
        Pass
        {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            #include "Plant.cginc"
            Texture2D _MainTex; SamplerState sampler_MainTex;
            struct v2f { float4 pos : SV_POSITION; float4 t : TEXCOORD0; float2 d : TEXCOORD1; };
            v2f vert(Leafy v) { v2f o; float3 p; float2 d; float s; plant(v,_Sun,p,o.t,o.d.x,d,s); o.d.y=dot(p,_Sun); o.pos=mul(UNITY_MATRIX_VP,float4(turn(p),1.)); return o; }
            float4 frag(v2f i) : SV_Target { if(_MainTex.Sample(sampler_MainTex,i.d.x<.5?i.t.xy:i.t.zw).a<.36) discard; return i.d.y; }
            ENDCG
        }
    }
    SubShader
    {
        Tags { "Rally"="Solid" }
        Pass
        {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            struct v2f { float4 pos : SV_POSITION; float d : TEXCOORD0; };
            v2f vert(float4 p : POSITION) { v2f o; float4 w=mul(unity_ObjectToWorld,p); o.d=dot(turn(w.xyz),_Sun); o.pos=mul(UNITY_MATRIX_VP,w); return o; }
            float4 frag(v2f i) : SV_Target { return i.d; }
            ENDCG
        }
    }
    SubShader
    {
        Tags { "Rally"="Car" }
        Pass
        {
            Cull Off
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            struct v2f { float4 pos : SV_POSITION; float d : TEXCOORD0; };
            v2f vert(float4 p : POSITION) { v2f o; float4 w=mul(unity_ObjectToWorld,p); o.d=dot(turn(w.xyz),_Sun); o.pos=mul(UNITY_MATRIX_VP,w); return o; }
            float4 frag(v2f i) : SV_Target { return i.d; }
            ENDCG
        }
    }
}
