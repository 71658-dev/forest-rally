import sys;sys.path.insert(0,'/tmp/w')
import bpy,common as C
def append(names):
    for nm in names:
        with bpy.data.libraries.load(f'/tmp/w/parts/{nm}.blend') as (a,b): b.collections=[nm.upper()]
        bpy.context.scene.collection.children.link(b.collections[0])
if __name__=='__main__':
    C.reset();append(['wheels','interior','aero'])
    C.render('/tmp/w/out/prog.png',(-3.6,-4.3,1.7),(1.2,0,.6),lens=48,res=(1280,720),samples=40,threads=4,strength=1.3)
