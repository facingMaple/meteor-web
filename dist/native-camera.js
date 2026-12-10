import {Vector3} from './vendor/three.module.js';

// Meteor.exe 004f5e70 checks forward.x² + forward.y² < float(0.1)
// and the up-vector sign before accepting further pitch. Convert its
// normalized direction test to a non-inverting Web angle bound. The native
// incremental rotation can overshoot by one input sample; Web clamps exactly.
export const NATIVE_CAMERA_PITCH_LIMIT=Math.acos(Math.sqrt(Math.fround(.1)));
// 004f5de0: -(mousespeed+1)*mouseY*float(1/280), in degrees.
export const NATIVE_CAMERA_PITCH_SCALE=51*Math.fround(1/280)*Math.PI/180;
export function clampCameraPitch(pitch){
  return Math.max(-NATIVE_CAMERA_PITCH_LIMIT,Math.min(NATIVE_CAMERA_PITCH_LIMIT,pitch));
}
export function cameraOrbitOffset(yaw,pitch,distance){
  const horizontal=Math.cos(pitch)*distance;
  return new Vector3(Math.sin(yaw)*horizontal,Math.sin(pitch)*distance,Math.cos(yaw)*horizontal);
}
