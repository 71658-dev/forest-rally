Shader "Rally/Car"
{
    Properties { _MainTex ("Colour", 2D) = "white" {} _Gloss ("Roughness", 2D) = "white" {} _Color ("Colour, cover", Vector) = (1,1,1,1) _Glow ("Glow", Vector) = (0,0,0,0) _Rough ("Roughness, metal; below 0: from the corners", Vector) = (-1,0,0,0) [Enum(UnityEngine.Rendering.BlendMode)] _Src ("Src", Float) = 1 [Enum(UnityEngine.Rendering.BlendMode)] _Dst ("Dst", Float) = 0 _ZWrite ("ZWrite", Float) = 1 _Lift ("Lift", Float) = 0 }
    SubShader
    {
        Tags { "Queue"="Geometry-10" "RenderType"="Opaque" "Rally"="Car" }
        Pass
        {
            Cull Off ZWrite [_ZWrite] Blend [_Src] [_Dst] Offset [_Lift], [_Lift]
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            Texture2D _MainTex, _Gloss, _SkyTex; SamplerState sampler_MainTex, sampler_Gloss, sampler_SkyTex; float4 _Color, _Glow, _Rough;
            struct appdata { float4 p : POSITION; float3 n : NORMAL; float2 t : TEXCOORD0; float4 c : COLOR; float4 r : TEXCOORD1; };
            struct v2f { float4 pos : SV_POSITION; float3 w : TEXCOORD0; float3 n : TEXCOORD1; float2 t : TEXCOORD2; float3 c : TEXCOORD3; float3 r : TEXCOORD4; };
            v2f vert(appdata v) { v2f o; float4 w=mul(unity_ObjectToWorld,v.p); o.pos=mul(UNITY_MATRIX_VP,w); o.w=turn(w.xyz); o.n=turn(mul((float3x3)unity_ObjectToWorld,v.n)); o.t=v.t; o.c=v.c.rgb*v.c.rgb*4.; o.r=v.r.xyz; return o; }
            float3 mirror(float3 r,float ro) // the sky seen in the paint; below the horizon, and in rough paint, the light from all around
            {
                float az=atan2(r.x,-r.z)-atan2(_Sun.x,-_Sun.z), v=.5-asin(clamp(r.y,-1.,1.))/PI_; float3 c=_SkyTex.SampleLevel(sampler_SkyTex,float2(.5+az/6.2831853,1.-min(v,.518)/.529),ro*7.).rgb; c=pow(c,1.6); c=c/(1.-c*.86)*.62*float3(1.08,.99,.92);
                return lerp(around(r),lerp(c,_FogC,smoothstep(.13,-.015,r.y)*.6)*smoothstep(-.25,.10,r.y)+around(r)*.35*(1.-smoothstep(-.25,.10,r.y)),1.-smoothstep(.35,.8,ro));
            }
            float4 frag(v2f i,float face : VFACE) : SV_Target
            {
                float3 e=turn(_WorldSpaceCameraPos)-i.w, v=normalize(e), n=normalize(i.n); if(dot(n,v)<0.) n=-n; float4 k=_MainTex.Sample(sampler_MainTex,i.t); float3 c=k.rgb*i.c*_Color.rgb; float ro,me,o=1.;
                if(_Rough.x<0.){ ro=i.r.x; me=i.r.y; o=1.-i.r.z; } else { float2 g=_Gloss.Sample(sampler_Gloss,i.t).rg; ro=_Rough.x*g.g; me=_Rough.y; if(_Rough.z>0.) o=g.r; }
                ro=clamp(ro,.05,1.); float d=.35+.65*smoothstep(0.,.7,o); o=.13+.87*o; float s=sunSeen(i.w+n*.02,n)*d, nl=saturate(dot(n,_Sun)), nv=max(.05,dot(n,v)); float3 h=normalize(v+_Sun), f0=lerp((float3).04,c,me); float a2=ro*ro; a2*=a2; float nh=saturate(dot(n,h)), q=nh*nh*(a2-1.)+1., vis=.5/max(.05,lerp(2.*nl*nv,nl+nv,ro));
                float3 fr=f0+(1.-f0)*pow(1.-saturate(dot(v,h)),5.), fe=f0+(max((1.-ro).xxx,f0)-f0)*pow(1.-nv,5.);
                float3 col=c*(1.-me)*(_SunC*REC*nl*s+(hemi(n)+around(n)*.95)*o)+_SunC*nl*s*min(20.,a2/(PI_*q*q)*vis)*fr+mirror(reflect(-v,n),ro)*fe*o*.95+_Glow.rgb;
                float al=_Color.a; if(al<1.) al=saturate(al+dot(fe,(float3).33)*.8); return float4(finish(col,i.w),al);
            }
            ENDCG
        }
    }
}
