export const RADAR_RANGE = 24;

export function radarPoint(origin, target, yaw, radius, edge = false) {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const distance = Math.hypot(dx, dz);
  const offscreen = distance > RADAR_RANGE;
  if (!Number.isFinite(distance) || (offscreen && !edge)) return null;
  const scale = radius / (offscreen ? distance : RADAR_RANGE);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { x: (dx * cos - dz * sin) * scale, y: (dx * sin + dz * cos) * scale, offscreen };
}

function diamond(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size, y);
  ctx.closePath();
}

export function drawBattleRadar(canvas, { position, enemies = [], allies = [], mission }, yaw) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const center = canvas.width / 2, radius = center - 12;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!position) return;
  ctx.save();
  ctx.translate(center, center);
  ctx.strokeStyle = '#c9ae7952';
  ctx.lineWidth = 1;
  for (const ring of [radius / 2, radius]) {
    ctx.beginPath();
    ctx.arc(0, 0, ring, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9ae7918';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius, -Math.PI * .70, -Math.PI * .30);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#83c8bd';
  ctx.lineWidth = 2;
  for (const ally of allies) {
    const point = radarPoint(position, ally, yaw, radius);
    if (!point) continue;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ef7d65';
  for (const enemy of enemies) {
    const point = radarPoint(position, enemy, yaw, radius);
    if (!point) continue;
    diamond(ctx, point.x, point.y, 4);
    ctx.fill();
  }
  const objective = mission?.objective?.position;
  const goal = objective && radarPoint(position, objective, yaw, radius, true);
  if (goal) {
    ctx.strokeStyle = '#f6cb78';
    ctx.lineWidth = 2;
    if (goal.offscreen) {
      ctx.save();
      ctx.translate(goal.x, goal.y);
      ctx.rotate(Math.atan2(goal.y, goal.x) + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-4, 4);
      ctx.lineTo(0, -2);
      ctx.lineTo(4, 4);
      ctx.stroke();
      ctx.restore();
    } else ctx.strokeRect(goal.x - 4, goal.y - 4, 8, 8);
  }
  const revive = mission?.objective?.revive?.position;
  if (revive) {
    const point = radarPoint(position, revive, yaw, radius, true);
    if (point) {
      ctx.save();
      ctx.translate(point.x, point.y);
      ctx.fillStyle = '#13322d';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#99ffdf';
      ctx.fillRect(-7, -2, 14, 4); ctx.fillRect(-2, -7, 4, 14);
      ctx.restore();
    }
  }
  ctx.fillStyle = '#fff2d0';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, 4);
  ctx.lineTo(0, 2);
  ctx.lineTo(-5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
