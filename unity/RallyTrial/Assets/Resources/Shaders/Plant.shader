Shader "Rally/Plant"
{
    Properties { _MainTex ("Colour", 2D) = "white" {} _Bump ("Shape", 2D) = "grey" {} _Atlas ("Atlas", Vector) = (16,4,8,2) _Sway ("Sway", Float) = 0 }
    SubShader
    {
        Tags { "Queue"="Geometry+100" "RenderType"="TransparentCutout" "Rally"="Plant" }
        Pass
        {
            Cull Off AlphaToMask On
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #pragma multi_compile_local SCANNED GROWN CLUMP SHRUB
            #include "Rally.cginc"
            #include "Plant.cginc"
            Texture2D _MainTex, _Bump; SamplerState sampler_MainTex, sampler_Bump; float4 _MainTex_TexelSize;
            struct v2f { float4 pos : SV_POSITION; float4 t : TEXCOORD0; float3 w : TEXCOORD1; float4 a : TEXCOORD2; float4 b : TEXCOORD3; float2 d : TEXCOORD4; }; // a: mix of both pictures, tint, kind, dress; b: height 0 to 1, height in m, place across, width
            v2f vert(Leafy v) { v2f o; float s; plant(v,turn(_WorldSpaceCameraPos)-turn(v.p.xyz),o.w,o.t,o.a.x,o.d,s); o.a.yzw=float3(v.c.w,s,floor(v.s.z*.1+.01)); o.b=float4(v.c.y,v.s.x,v.c.x*2.,v.s.y); o.pos=mul(UNITY_MATRIX_VP,float4(turn(o.w),1.)); return o; }

            float dth(float2 p){ return frac(52.9829189*frac(dot(floor(p),float2(.06711056,.00583715)))); }
            static const float3 SO[6]={float3(0.,0.,0.),float3(1.02,1.16,.50),float3(.64,.49,.87),float3(.64,1.21,.90),float3(2.05,1.12,.42),float3(1.33,.74,.76)};
            float3 tintOf(float k,float3 c,float v,float so){ float3 t=lerp(float3(1.10,.98,.84),float3(.90,1.03,1.08),v); if(so>.5) t=SO[int(so+.5)]*lerp(float3(1.06,.92,1.),float3(.95,1.06,1.),v); return lerp((float3)1.,t,k>6.5?smoothstep(.25,.45,(c.r-c.b)/(c.r+c.b+.001)):smoothstep(-.06,.06,(c.g-c.r)/(c.g+c.r+.001))); }
            float crownSun(float3 n,float3 sun,float up){ return lerp(.42,1.34,smoothstep(-.55,.75,dot(n,sun)))*(.70+.30*smoothstep(.30,.75,up)); }
            float crownSky(float3 n,float up){ return (.86+.30*smoothstep(-.6,.8,n.y))*lerp(.80,1.10,smoothstep(.25,.95,up)); }

            float4 frag(v2f i) : SV_Target
            {
                float vF=i.a.x, vK=i.a.y, vKd=i.a.z, vSo=i.a.w, vY=i.b.x, vH=i.b.y, qx=i.b.z; float4 pc; float2 gx=ddx(i.t.xy), gy=ddy(i.t.xy);
                if(vF<=0.) pc=_MainTex.SampleGrad(sampler_MainTex,i.t.xy,gx,gy); else if(vF>=1.) pc=_MainTex.SampleGrad(sampler_MainTex,i.t.zw,gx,gy); else pc=lerp(_MainTex.SampleGrad(sampler_MainTex,i.t.xy,gx,gy),_MainTex.SampleGrad(sampler_MainTex,i.t.zw,gx,gy),vF);
                float2 ts=_MainTex_TexelSize.zw; float lod=max(0.,.5*log2(max(dot(gx*ts,gx*ts),dot(gy*ts,gy*ts)))); pc.a=min(1.,pc.a*(1.+lod*.20)); float4 c;
                #if defined(SCANNED)
                c=float4(pc.rgb*tintOf(vKd,pc.rgb,frac(vK*37.),vSo)*vK,pc.a);
                #elif defined(CLUMP)
                float gr=dot(pc.rgb,float3(.3,.6,.1)), dry=frac(vK*37.); float3 cc=vKd>5.5?pc.rgb*vK:vK>1.5?gr*lerp(float3(2.3,.92,.46),float3(2.2,1.45,.55),smoothstep(.75,1.1,vK-2.))*(vK-2.):lerp(pc.rgb,gr*float3(1.62,1.32,.62),.50*dry*dry)*lerp(float3(1.06,.98,.90),float3(.94,1.03,1.02),frac(vK*91.))*vK;
                float dt=dth(i.pos.xy), rt=smoothstep(0.,.26,vY+dt*.10-.05); c=float4(lerp(cc*float3(.42,.38,.30),cc,rt),pc.a*smoothstep(-.02,.07,vY+dt*.08-.05));
                #else
                c=float4(pc.rgb*lerp(float3(1.10,.98,.84),float3(.90,1.03,1.08),frac(vK*37.))*vK,pc.a);
                #if defined(SHRUB)
                float dt=dth(i.pos.xy); c.rgb*=smoothstep(-.05,.30,vY+dt*.10-.05); c.a*=smoothstep(-.02,.07,vY+dt*.08-.05);
                #endif
                #endif
                c.a=cover(c.a,.42); if(c.a<=0.) discard;
                float3 nq; if(vF<=0.) nq=_Bump.SampleLevel(sampler_Bump,i.t.xy,lod).rgb; else if(vF>=1.) nq=_Bump.SampleLevel(sampler_Bump,i.t.zw,lod).rgb; else nq=lerp(_Bump.SampleLevel(sampler_Bump,i.t.xy,lod).rgb,_Bump.SampleLevel(sampler_Bump,i.t.zw,lod).rgb,vF);
                float3 D=float3(i.d.x,0.,i.d.y), R=float3(i.d.y,0.,-i.d.x); float2 nn=nq.rg*2.-1.; float3 nw=normalize(R*nn.x+float3(0.,nn.y,0.)+D*sqrt(max(.05,1.-dot(nn,nn)))); float op=nq.b, o2=smoothstep(.02,.85,op);
                #if defined(CLUMP) || defined(SHRUB)
                nw=normalize(nw+float3(0.,.9,0.)+_Sun*.25); o2*=lerp(.55,1.,vY); float s=sunSeen(i.w,nw); float b=pow(max(dot(-D,_Sun),0.),2.5);
                float3 col=c.rgb*(hemi(nw)*(1.25+.75*o2)+_SunC*REC*saturate(dot(nw,_Sun))*s*(.22+1.05*o2)+_SunC*b*o2*.34);
                #else
                nw=normalize(nw+float3(0.,.22,0.)+_Sun*.25); float3 cn=normalize(R*qx*1.1+D*sqrt(max(.04,1.-qx*qx))*.8+float3(0.,(vY-.62)*2.2,0.));
                float3 col=c.rgb*(hemi(nw)*(.80+.95*o2)*crownSky(cn,vY)+_SunC*REC*saturate(dot(nw,_Sun))*(.08+1.15*o2*o2)*lerp(.30,1.,smoothstep(.12,.85,vY*vH/15.))*crownSun(cn,_Sun,vY));
                float b=max(dot(-D,_Sun),0.); b=.12*b+.26*pow(b,5.); float leaf=smoothstep(-.02,.06,c.g-c.b); col+=c.rgb*lerp((float3)1.,float3(1.16,1.08,.62),leaf)*_SunC*b*(.25+.75*o2)*leaf; // through the needles from behind
                col+=c.rgb*_SunC*float3(.270,.246,.172)*(.62-.38*nw.y)*(.16+.84*exp(-max(vY*vH,0.)*.13))*(.45+.55*o2); // thrown back up by the road
                #endif
                return float4(finish(col,i.w),c.a);
            }
            ENDCG
        }
    }
}
