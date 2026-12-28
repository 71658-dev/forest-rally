// Road and forest floor: six layers, as in groundMaterial() of src/world.js (smooth quality, dry).
Shader "Rally/Ground"
{
    SubShader
    {
        Tags { "Queue"="Geometry+400" "RenderType"="Opaque" "Rally"="Ground" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #include "Rally.cginc"
            Texture2DArray _A, _N; SamplerState sampler_A, sampler_N;
            struct appdata { float4 p : POSITION; float3 n : NORMAL; float2 g : TEXCOORD0; float3 r : TEXCOORD1; };
            struct v2f { float4 pos : SV_POSITION; float3 w : TEXCOORD0; float3 n : TEXCOORD1; float2 g : TEXCOORD2; float3 r : TEXCOORD3; };
            v2f vert(appdata v) { v2f o; o.pos=UnityObjectToClipPos(v.p); o.w=turn(v.p.xyz); o.n=turn(v.n); o.g=v.g; o.r=v.r; return o; }

            float mipAt(float2 a,float2 b,float n){ float x=dot(a,a),y=dot(b,b); return .5*log2(max(1e-12,max(min(x,y),max(x,y)/(n*n))))+9.; }
            float4 A(float2 uv,float i,float l){ return _A.SampleLevel(sampler_A,float3(uv,i),l); }
            float4 Nm(float2 uv,float i,float l){ return _N.SampleLevel(sampler_N,float3(uv,i),l); }
            float lay(float w,float i,float2 uv,float2 dx,float2 dy,inout float3 n,inout float t){ w*=smoothstep(.05,.15,w); if(w<=.02) return 0.; float3 q=Nm(uv,i,mipAt(dx,dy,1.)).rgb; float h=w*(.12+q.b*q.b*1.6); h=h*h; n+=float3(q.rg*2.-1.,q.b)*h; t+=h; return h; }
            void tint(float h,float i,float2 uv,float2 dx,float2 dy,float t,inout float3 c,inout float a){ h*=smoothstep(.015,.04,h/t); if(h>0.){ float3 k; if(h<.25*t) k=A(uv,i,mipAt(dx,dy,2.)).rgb; else k=_A.SampleGrad(sampler_A,float3(uv,i),dx,dy).rgb; c+=k*h; a+=h; } }
            float2 r1(float2 p){ return float2(.8*p.x-.6*p.y,.6*p.x+.8*p.y); }

            float4 frag(v2f i) : SV_Target
            {
                float3 vR=i.r; float2 vG=i.g, P=i.w.xz, dx=ddx(P), dy=ddy(P), gx=float2(vG.y,vR.x), gxx=ddx(gx), gxy=ddy(gx); float3 e=turn(_WorldSpaceCameraPos)-i.w; float far=length(e);
                float ao=abs(gx.x), g=vG.x, cs=dot(vR.yz,vR.yz), sl=0., bank=0., deep=0.;
                if(cs>.5&&ao<6.){ deep=.55+.45*sin(vR.x*.11+1.3*sin(vR.x*.037))*sin(vR.x*.053+sign(gx.x)); float2 o=e.xz/max(e.y,.5*length(e.xz));
                  float2 q=float2((ao-.86)/.34,(ao-1.50)/.24); o*=.09*deep*exp(-q.x*q.x)-.03*exp(-q.y*q.y); P-=o; gx-=float2(o.x*vR.y-o.y*vR.z,o.x*vR.z+o.y*vR.y); ao=abs(gx.x);
                  q=float2((ao-.86)/.34,(ao-1.50)/.24); bank=exp(-q.y*q.y); sl=.13*deep*exp(-q.x*q.x)*5.88*q.x-.055*bank*8.33*q.y-.018*min(ao,3.2)*smoothstep(.2,1.4,ao); }
                float px=log2(max(1e-5,min(length(dx),length(dy)))*512.)+1.; float3 b1=A(P*.013,2.,px-6.27).rgb, b2=A(P*.0041+.3,1.,px-7.93).rgb; float lo=b1.g*1.9+b2.r*.8;
                float rq=(ao-.86)/.36, mq=gx.x/.40, rut=exp(-rq*rq), mid=exp(-mq*mq), rim=smoothstep(1.7,3.5,ao)*step(ao,30.);
                float n3=A(P*.047+.17,3.,px-4.41).r, n4=Nm(P*.021+.6,0.,px-5.57).b;
                float road=1.-smoothstep(.16,.66,g+((lo-1.05)*.40+(n3-.3)*1.5+(n4-.5)*.5)*smoothstep(0.,.12,g)*(1.-smoothstep(.75,1.,g)));
                float st=road*clamp(.12+mid*.42+rim*(.08+1.5*smoothstep(.30,.46,n3))-rut*.42+(lo-1.)*.55,0.,1.), gv=road*(1.-st*.85), rest=1.-road, lv=rest*smoothstep(.66,1.02,lo+.16*(1.-smoothstep(4.,9.,ao))), ms=rest-lv, fl=ms*smoothstep(3.7,7.5,ao+(n3-.3)*4.)*smoothstep(.30,.52,n4+.30*smoothstep(6.,14.,ao)); ms-=fl;
                float3 c=0.,n=0.; float t=1e-5; float rt=road*(1.-smoothstep(1.75,2.08,ao))*step(.5,cs)*.85; gv*=1.-rt; st*=1.-rt*.8; float2 u=float2(.494+gx.x/4.16,gx.y/4.16), ux=gxx/4.16, uy=gxy/4.16; float h0=0.;
                if(rt>.004){ float3 q=_N.SampleGrad(sampler_N,float3(u,4.),ux,uy).rgb; h0=rt*(.12+q.b*q.b*1.6); h0*=h0; float2 m=q.rg*2.-1.; m=float2(vR.y*m.x-vR.z*m.y,-vR.z*m.x-vR.y*m.y); n+=float3(m,q.b)*h0; t+=h0; }
                float fall=road*smoothstep(1.2,3.6,ao)*step(ao,30.)*smoothstep(.20,.44,n3)*.55, bl=.56*(1.+7.*smoothstep(14.,55.,far)); float2 rP=r1(P), rx=r1(dx), ry=r1(dy);
                float h1=lay(gv,0.,P*.62,dx*.62,dy*.62,n,t), h3=lay(fall,3.,P*.55+.2,dx*.55,dy*.55,n,t), h4=lay(st,1.,rP*.36,rx*.36,ry*.36,n,t), h5=lay(ms,2.,P*.56,dx*bl,dy*bl,n,t), h6=lay(lv,3.,rP*.50,rx*.50,ry*.50,n,t), h7=lay(fl,5.,rP*.47+.13,rx*.47,ry*.47,n,t); float fs=h7/t, a=1e-9;
                tint(h0,4.,u,ux,uy,t,c,a); tint(h1,0.,P*.62,dx*.62,dy*.62,t,c,a); tint(h3,3.,P*.55+.2,dx*.55,dy*.55,t,c,a); tint(h4,1.,rP*.36,rx*.36,ry*.36,t,c,a); tint(h5,2.,P*.56,dx*bl,dy*bl,t,c,a); tint(h6,3.,rP*.50,rx*.50,ry*.50,t,c,a); tint(h7,5.,rP*.47+.13,rx*.47,ry*.47,t,c,a);
                c/=a; n/=t; float2 gN=n.xy*(1.5-.7*rut*road); float gH=n.z;
                if(cs>.5&&road>.01){ gN-=road*sl*sign(gx.x)*float2(vR.y,-vR.z); c*=1.+road*(.30*bank*smoothstep(.2,.6,gH+.15)-.42*rut*deep); }
                c*=lerp(.40,1.18,smoothstep(.02,.66,gH)); c*=lerp(1.,.72,rut*road); c*=.66+.36*lo;
                float gW=road*smoothstep(.93,1.10,lo)*(.30+.70*rut)*smoothstep(.70,.34,gH+(1.-rut)*.10); gN*=1.-.8*gW; c*=1.-.46*gW-.16*road*smoothstep(.9,1.15,lo);
                float gy=dot(c,float3(.3,.6,.1)); c=lerp(c*float3(.90,.84,.78),lerp(gy.xxx,c,.80)*lerp(float3(.55,.54,.29),float3(.68,.50,.30),smoothstep(.80,1.12,lo+(n3-.3)*.8)),rest*(1.-fs))*lerp(1.,.95,fs);
                float fd=rest*smoothstep(4.,14.,far); if(fd>0.){ float tu=Nm(rP*.17+.4,2.,max(0.,px-2.56)).b, tw=Nm(P*.049+.7,5.,max(0.,px-4.35)).b, k=(tu-.53)*2.+(tw-.5)*1.3; c*=lerp((float3)1.,clamp(float3(1.+k*1.05,1.+k,1.+k*.8),.45,1.6),fd); }
                float3 gn=normalize(i.n), nn=normalize(float3(gN.x,0.,gN.y)+gn*sqrt(max(.08,1.-dot(gN,gN)))); float s=sunSeen(i.w,gn), nl=saturate(dot(nn,_Sun));
                float3 v=e/far, hv=normalize(v+_Sun); float ro=lerp(lerp(.98,.82,rut*road),.16,gW), a2=ro*ro; a2*=a2; float nh=saturate(dot(nn,hv)), dn=nh*nh*(a2-1.)+1., sp=a2/(PI_*dn*dn)*.25/max(.1,saturate(dot(v,hv))); // damp hollows shine
                float3 col=c*(_SunC*REC*nl*s+hemi(nn)+around(nn)*.95)+_SunC*nl*s*sp*.04+around(reflect(-v,nn))*(.04+.25*gW*pow(1.-saturate(dot(nn,v)),4.));
                return float4(finish(col,i.w),1.);
            }
            ENDCG
        }
    }
}
