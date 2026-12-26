// POS 290 has one low sweep. Its last few metres are still travelling during
// the Action phase. Blend (3175..3215 on P0) lifts the spear back to stance.
// Extend the existing strike at dispatch, before the original window vanishes
// from segment.attacks. Do not add a second attack index or modify shared POS.
export function meleeWindows(segment) {
  const { pose, attacks, frameIntervals } = segment;
  if (segment.blend || !frameIntervals?.length) return attacks;
  if (segment.poseId===562 && attacks.length) {
    // Both 伏龙翔天破 windows end beyond the entire pose. A late arrival
    // must only receive the current hit, not the earlier spin as well.
    const [first,second]=pose.attacks;
    if (second && first.end>pose.end && second.end>pose.end) {
      return attacks.flatMap(hit=>{
        const end=hit.index===0 ? second.start-1 : pose.end;
        return frameIntervals.some(r=>r.from<end+1 && r.to>=hit.start) ? [{...hit,end}] : [];
      });
    }
  }
  if (segment.poseId!==290) return attacks;
  const strike=pose.attacks[0];
  if (!strike?.bones.includes('weapon')) return attacks;
  const action=pose.phases.find(p=>p.type==='action' && p.start<=strike.end && p.end>=strike.end);
  if (!action || action.end<=strike.end ||
      !frameIntervals.some(r=>r.from<action.end+1 && r.to>=strike.start)) return attacks;
  return [{...strike,index:0,end:action.end}, ...attacks.filter(a=>a.index!==0)];
}

// Same body cylinder as the original point test. Clip the segment to the
// target's height first, then project its centre onto the remaining XZ line.
// This catches fast tips without inflating thrusts, high kicks or backswings.
const radiusSq=.9**2, halfHeight=1.45;
export function meleeContact(points, previous, center) {
  for (let i=0;i<points.length;i++) {
    const b=points[i];
    const x=b.x-center.x, y=b.y-center.y, z=b.z-center.z;
    if (Math.abs(y)<halfHeight && x*x+z*z<radiusSq) return b;
    if (!previous) continue;
    const a=previous[i], dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z;
    // A hand swap can move the dummy discontinuously. Don't draw a diagonal
    // across the character on that step.
    if (dx*dx+dy*dy+dz*dz>16) continue;
    let lo=0, hi=1;
    if (Math.abs(dy)<1e-8) {
      if (Math.abs(y)>=halfHeight) continue;
    } else {
      const u=(-halfHeight-y)/dy, v=(halfHeight-y)/dy;
      lo=Math.max(0,Math.min(u,v));
      hi=Math.min(1,Math.max(u,v));
      if (hi<=lo) continue;
    }
    const t=Math.max(lo,Math.min(hi,-(x*dx+z*dz)/(dx*dx+dz*dz || 1)));
    if ((x+dx*t)**2+(z+dz*t)**2<radiusSq) return b.clone().lerp(a,t);
  }
}

// Never connect different weapons, windows, discontinuous source intervals
// or two separate casts. Store world points once per sample, not per enemy.
const previousStrikes=new WeakMap();
export function previousMeleePoints(actor,state,attack,points) {
  if (!points.length || !state.frameIntervals?.length || state.blend) return;
  let record=previousStrikes.get(actor);
  if (!record || record.serial!==state.serial || record.pose!==state.poseId ||
      record.weapon!==actor.weaponModel || record.character!==actor.character) {
    record={serial:state.serial,pose:state.poseId,weapon:actor.weaponModel,character:actor.character,windows:new Map()};
    previousStrikes.set(actor,record);
  }
  const last=record.windows.get(attack.index);
  record.windows.set(attack.index,{frame:state.frame,points});
  if (!last || points.length!==last.points.length || state.frame<=last.frame ||
      state.frame-last.frame>.50001) return;
  if (state.frameIntervals.some(r=>r.from<=last.frame+1e-6 && r.to>=state.frame-1e-6)) return last.points;
}
