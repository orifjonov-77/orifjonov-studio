import Peer, { DataConnection } from 'peerjs';
import * as THREE from 'three';
import { createDefaultCustomization, getCarById } from '../data/cars';
import { BuiltCarRig, CarBuilder } from '../graphics/CarBuilder';

export interface RemotePlayerState {
  id: string;
  name: string;
  carId: string;
  color: string;
  x: number;
  z: number;
  heading: number;
  speedKmh: number;
  lastSeen: number;
}

interface RemotePlayerEntity {
  state: RemotePlayerState;
  rig: BuiltCarRig;
  targetPos: THREE.Vector3;
  targetHeading: number;
}

export class MultiplayerManager {
  private scene: THREE.Scene;
  private peer: Peer | null = null;
  private connections: DataConnection[] = [];
  private channel: BroadcastChannel | null = null;
  private remotes = new Map<string, RemotePlayerEntity>();
  private group = new THREE.Group();

  public myId = 'p_' + Math.random().toString(36).slice(2, 8);
  public roomCode = '';
  public isConnected = false;
  public isHost = false;
  private sendAccum = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.group);
  }

  hostRoom(roomCode: string, onStatus: (msg: string) => void): void {
    this.disconnect();
    this.roomCode = roomCode.trim().toUpperCase();
    this.isHost = true;
    const peerId = `uzdrive-room-${this.roomCode}`;

    this.setupBroadcastChannel();
    try {
      this.peer = new Peer(peerId);
      this.peer.on('open', () => {
        this.isConnected = true;
        onStatus(`Xona ochildi! Kod: ${this.roomCode}`);
      });
      this.peer.on('connection', (conn) => {
        this.setupConnection(conn, onStatus);
      });
      this.peer.on('error', () => {
        this.isConnected = true;
        onStatus(`Lokal xona faol: ${this.roomCode}`);
      });
    } catch {
      this.isConnected = true;
      onStatus(`Lokal xona faol: ${this.roomCode}`);
    }
  }

  joinRoom(roomCode: string, onStatus: (msg: string) => void): void {
    this.disconnect();
    this.roomCode = roomCode.trim().toUpperCase();
    this.isHost = false;
    const hostPeerId = `uzdrive-room-${this.roomCode}`;

    this.setupBroadcastChannel();
    try {
      this.peer = new Peer();
      this.peer.on('open', () => {
        const conn = this.peer!.connect(hostPeerId);
        this.setupConnection(conn, onStatus);
      });
      this.peer.on('error', () => {
        this.isConnected = true;
        onStatus(`Xonaga ulandi (Lokal): ${this.roomCode}`);
      });
    } catch {
      this.isConnected = true;
      onStatus(`Xonaga ulandi: ${this.roomCode}`);
    }
  }

  private setupBroadcastChannel(): void {
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(`uzdrive_${this.roomCode}`);
      this.channel.onmessage = (ev) => {
        const data = ev.data as RemotePlayerState;
        if (data && data.id && data.id !== this.myId) {
          this.handleRemoteState(data);
        }
      };
    }
  }

  private setupConnection(conn: DataConnection, onStatus: (msg: string) => void): void {
    conn.on('open', () => {
      this.isConnected = true;
      this.connections.push(conn);
      onStatus(`O'yinchi ulandi! (${this.connections.length} ta)`);
    });
    conn.on('data', (raw) => {
      const data = raw as RemotePlayerState;
      if (data && data.id && data.id !== this.myId) {
        this.handleRemoteState(data);
        if (this.isHost) {
          // Relay to other peers
          for (const c of this.connections) {
            if (c !== conn && c.open) c.send(data);
          }
        }
      }
    });
    conn.on('close', () => {
      this.connections = this.connections.filter((c) => c !== conn);
    });
  }

  private handleRemoteState(state: RemotePlayerState): void {
    let entity = this.remotes.get(state.id);
    if (!entity) {
      const spec = getCarById(state.carId);
      const custom = createDefaultCustomization(spec);
      custom.color = state.color || spec.defaultColor;
      const rig = CarBuilder.build(spec, custom, { addSpotLights: false, highDetail: false });
      rig.root.position.set(state.x, 0, state.z);
      rig.root.rotation.y = state.heading;
      this.group.add(rig.root);
      entity = {
        state,
        rig,
        targetPos: new THREE.Vector3(state.x, 0, state.z),
        targetHeading: state.heading,
      };
      this.remotes.set(state.id, entity);
    } else {
      entity.state = state;
      entity.targetPos.set(state.x, 0, state.z);
      entity.targetHeading = state.heading;
    }
  }

  update(
    dt: number,
    myName: string,
    carId: string,
    color: string,
    x: number,
    z: number,
    heading: number,
    speedKmh: number
  ): void {
    if (!this.isConnected) return;

    this.sendAccum += dt;
    if (this.sendAccum >= 0.05) {
      this.sendAccum = 0;
      const payload: RemotePlayerState = {
        id: this.myId,
        name: myName,
        carId,
        color,
        x,
        z,
        heading,
        speedKmh,
        lastSeen: Date.now(),
      };
      this.channel?.postMessage(payload);
      for (const c of this.connections) {
        if (c.open) c.send(payload);
      }
    }

    // Smoothly interpolate remote cars
    const now = Date.now();
    for (const [id, ent] of this.remotes.entries()) {
      if (now - ent.state.lastSeen > 8000) {
        this.group.remove(ent.rig.root);
        this.remotes.delete(id);
        continue;
      }
      ent.rig.root.position.lerp(ent.targetPos, Math.min(1, 10 * dt));
      const diff = Math.atan2(
        Math.sin(ent.targetHeading - ent.rig.root.rotation.y),
        Math.cos(ent.targetHeading - ent.rig.root.rotation.y)
      );
      ent.rig.root.rotation.y += diff * Math.min(1, 10 * dt);
    }
  }

  getPlayerCount(): number {
    return this.remotes.size + (this.isConnected ? 1 : 0);
  }

  disconnect(): void {
    this.isConnected = false;
    this.connections.forEach((c) => c.close());
    this.connections = [];
    this.peer?.destroy();
    this.peer = null;
    this.channel?.close();
    this.channel = null;
    for (const ent of this.remotes.values()) {
      this.group.remove(ent.rig.root);
    }
    this.remotes.clear();
  }
}
