import * as T from './vendor/three.module.js';
import {mobileGraphics,mobileTextureQuality,loadGameTexture} from './mobile-resources.js';
import {dressProps} from './snow-city-props.js';
import {buildIronWalk} from './iron-walk.js';
import {buildIronWall} from './iron-wall.js';
import {buildFurnace} from './iron-furnace.js';

const sources={mask:'iron/taotie',rock:'sulfur/basalt',current:'sulfur/current',grain:'qiyun/limestone',
  wood:'zhaoxuan/timber',roof:'zhaoxuan/roof',brick:'zhaoxuan/brick',slate:'bagua/slate'};

const bridgeHeading=-.043;
function practiceReturn(game,actor,spawn){
  if(!actor.hero||spawn.name!=='D_user10')return spawn;
  // Clear the crossing overhead so the full camera arm fits behind the
  // fighter. Ground snapping in _placeFighter follows the ridged tread.
  const position=spawn.position.clone();
  position.x+=5.5*Math.sin(bridgeHeading);
  position.z+=5.5*Math.cos(bridgeHeading);
  return {position,yaw:bridgeHeading};
}

export async function enhanceIronPrison(model,props){
  const low=mobileGraphics&&mobileTextureQuality==='low',assets={},clock={value:0};
  const sun=new T.DirectionalLight(0xb6dfff,2.63),loader=new T.TextureLoader();
  const dispose=()=>{sun.shadow.dispose();for(const tex of Object.values(assets))tex.dispose();};
  try{
    const loads=await Promise.allSettled(Object.entries(sources).map(async([id,key])=>{
      const url=new URL('./assets/enhanced/maps/'+key+'.webp',import.meta.url);
      const map=await loadGameTexture(loader,url.href,id==='mask'?1024:640);
      map.colorSpace=T.SRGBColorSpace;
      if(id!=='mask')map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=low?2:6;
      assets[id]=map;
    }));
    const failed=loads.find(r=>r.status==='rejected');
    if(failed)throw new Error('炼铁狱材质加载失败',{cause:failed.reason});
    const nodes=model.children.filter(o=>o.userData.originalMap);
    for(const node of nodes)node.visible=false;
    const stage=new T.Group();stage.name='炼铁狱 · 十二悬桥';
    buildIronWall(stage,nodes,assets,clock,low);
    buildIronWalk(stage,nodes,assets,clock,low);
    buildFurnace(stage,nodes,assets,clock,low);
    const sync=dressProps(props,assets,low,{snow:false});
    sun.target.position.set(0,31,0);
    sun.position.set(-35,120,-25);
    sun.castShadow=!low;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-46,right:46,bottom:-53,top:53,near:2,far:164});
    sun.shadow.bias=-.00027;sun.shadow.normalBias=.033;
    const glow=new T.DirectionalLight(0xff682c,1.18);
    glow.position.set(5,-28,9);
    const rim=new T.DirectionalLight(0xffc192,.75);rim.position.set(17,9,13);
    model.add(stage,sun,sun.target,rim,glow,new T.HemisphereLight(0xa5cbff,0xf96e45,1.1));
    return {enhanced:true,sun,background:0x617794,fog:new T.FogExp2(0x383542,.0101),exposure:1,
      cameraDistance:8,cameraPitch:.235,
      // The first network slot backs onto the wall. Practice starts on
      // the fifth span, looking down its length. Story still starts at WP38.
      trainingSpawnName:'D_user10',practiceReturn,
      openingYaw:({x,y,z})=>y>14&&y<21&&x>8&&x<16?Math.PI+bridgeHeading:
        x>0&&Math.abs(z+16.18)<2?Math.PI/2+.012:0,
      update(dt){clock.value+=dt;sync();},onDispose:dispose};
  }catch(error){dispose();throw error;}
}
