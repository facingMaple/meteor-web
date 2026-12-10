import * as THREE from './vendor/three.module.js';

// Source sn03 IPItem02, flag references and safeA are reused. Pickup radius,
// ground recovery and the carrier attachment are browser contact adapters.
export class NativeMissionTreasure {
  constructor(host) {
    this.host = host;
    this.item = host.sceneItem(host.mission.treasureObject);
    this.instance = this.item?.instance;
    const exit = host.map.model.getObjectByName(host.mission.deliveryObject);
    if (!this.instance || !exit) throw new Error('一线天的原版通关信物或终点区域未能载入');
    host.map.model.updateMatrixWorld(true);
    this.destination = new THREE.Box3().setFromObject(exit);
    this.home = this.instance.root.position.clone();
    this.carrier = null;
    this.visual = this.instance.root.clone(true);
    this.visual.name = '通关信物';
    this.visual.position.set(0, 1.4, -.3);
    this.visual.quaternion.identity();
    this.blockedUntil = 0;
    this.contact = new THREE.Box3();
  }

  update() {
    const { host } = this;
    if (this.carrier) {
      const actor = this.carrier;
      if (actor.dead || actor.disposed || actor.scriptRemoved || actor.hp <= 0) {
        const point = actor.root.position;
        const floor = host.game._ground(point.x, point.z, point.y + 3);
        this.instance.root.position.copy(floor?.point ?? this.home);
        this.instance.root.updateMatrixWorld(true);
        this.visual.removeFromParent();
        this.instance.setActive(true);
        this.carrier = null;
        this.blockedUntil = host.clock + .5;
        host.emit({ type: 'info', text: '通关信物掉落' });
      } else {
        return;
      }
    }
    if (host.clock < this.blockedUntil) return;
    const point = this.instance.root.position;
    const nearby = [...host.actors.values()].filter(actor =>
      !actor.dead && !actor.disposed && !actor.scriptRemoved && actor.hp > 0 && !actor.scriptInputBlocked &&
      actor.root.position.distanceToSquared(point) <= 1.8 ** 2 && host.lineOfSight(actor, { root: { position: point } }));
    nearby.sort((a, b) => a.root.position.distanceToSquared(point) - b.root.position.distanceToSquared(point));
    const actor = nearby[0];
    if (!actor) return;
    this.carrier = actor;
    this.instance.setActive(false);
    actor.root.add(this.visual);
    host.emit({ type: 'info', text: actor.hero ? '已取得通关信物，前往右侧终点' : `${actor.name}夺得了通关信物` });
  }

  get delivered() {
    if (this.carrier !== this.host.actor(0)) return false;
    const feet = this.carrier.root.position, radius = this.host.game.hostPhysics.radius;
    this.contact.min.set(feet.x - radius, feet.y, feet.z - radius);
    this.contact.max.set(feet.x + radius, feet.y + 2.2, feet.z + radius);
    return this.destination.intersectsBox(this.contact);
  }

  get position() { return this.carrier?.root.position ?? this.instance.root.position; }

  dispose() {
    this.visual.removeFromParent();
    this.instance.root.position.copy(this.home);
    this.instance.root.updateMatrixWorld(true);
    this.instance.setActive(true);
    this.carrier = null;
  }
}
