import type Phaser from 'phaser';
import {
  CAMERA_DEAD_ZONE_X,
  CAMERA_DEAD_ZONE_Y,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_FOLLOW_LERP,
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_PAN_SPEED,
  CAMERA_ZOOM_LERP,
  MAP_HEIGHT,
  MAP_WIDTH,
} from '../../config/constants';
import { clamp } from '../utils/noise';

export interface CameraFollowTarget {
  x: number;
  y: number;
}

/**
 * Professional RTS Camera Controller:
 * - Frame-rate-independent exponential lerp following the player's Commander Ant
 * - Configurable central Dead Zone (camera stays steady inside; smoothly follows outside)
 * - Optional screen-space offset
 * - Strict clamping to actual world bounds (MAP_WIDTH x MAP_HEIGHT), never initial screen size
 * - Smooth interpolated mouse-wheel zoom keeping screen-to-world coordinates exact
 * - Free Arrow-Key & Middle-Mouse panning across the entire 8192x8192 world
 */
export class CameraController {
  private cam: Phaser.Cameras.Scene2D.Camera;
  private targetZoom = CAMERA_DEFAULT_ZOOM;
  private focusX = 0;
  private focusY = 0;
  private initialized = false;

  deadZoneX = CAMERA_DEAD_ZONE_X;
  deadZoneY = CAMERA_DEAD_ZONE_Y;
  offsetX = 0;
  offsetY = 0;

  constructor(cam: Phaser.Cameras.Scene2D.Camera) {
    this.cam = cam;
    this.cam.setBounds(0, 0, MAP_WIDTH, MAP_HEIGHT);
    this.cam.setZoom(CAMERA_DEFAULT_ZOOM);
    this.targetZoom = CAMERA_DEFAULT_ZOOM;
  }

  snapTo(worldX: number, worldY: number): void {
    this.focusX = clamp(worldX, 0, MAP_WIDTH);
    this.focusY = clamp(worldY, 0, MAP_HEIGHT);
    this.cam.centerOn(this.focusX, this.focusY);
    this.clampCameraScroll();
    this.initialized = true;
  }

  adjustZoomByWheel(dy: number): void {
    const factor = dy > 0 ? 0.88 : 1.13;
    this.targetZoom = clamp(this.targetZoom * factor, CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
  }

  resetZoom(): void {
    this.targetZoom = CAMERA_DEFAULT_ZOOM;
    this.cam.setZoom(CAMERA_DEFAULT_ZOOM);
    this.clampCameraScroll();
  }

  panByScreenDelta(dxPx: number, dyPx: number): void {
    this.cam.scrollX -= dxPx / this.cam.zoom;
    this.cam.scrollY -= dyPx / this.cam.zoom;
    this.clampCameraScroll();
    this.syncFocusFromCamera();
  }

  panByInput(dirX: number, dirY: number, dt: number): boolean {
    if (dirX === 0 && dirY === 0) return false;
    const len = Math.hypot(dirX, dirY) || 1;
    const speed = CAMERA_PAN_SPEED / this.cam.zoom;
    this.cam.scrollX += (dirX / len) * speed * dt;
    this.cam.scrollY += (dirY / len) * speed * dt;
    this.clampCameraScroll();
    this.syncFocusFromCamera();
    return true;
  }

  update(dt: number, followEnabled: boolean, target: CameraFollowTarget | null): void {
    // 1. Smooth zoom interpolation (keep current center locked while zooming)
    const zoomDiff = this.targetZoom - this.cam.zoom;
    if (Math.abs(zoomDiff) > 0.0005) {
      const centerX = this.cam.worldView.centerX;
      const centerY = this.cam.worldView.centerY;
      const t = 1 - Math.exp(-CAMERA_ZOOM_LERP * dt);
      this.cam.setZoom(this.cam.zoom + zoomDiff * t);
      this.cam.centerOn(centerX, centerY);
      this.clampCameraScroll();
    }

    // 2. Smooth dead-zone follow interpolation around the Commander / controlled unit
    if (!followEnabled || !target) return;

    if (!this.initialized) {
      this.snapTo(target.x + this.offsetX, target.y + this.offsetY);
      return;
    }

    const desiredX = target.x + this.offsetX;
    const desiredY = target.y + this.offsetY;
    const viewCenterX = this.cam.worldView.centerX;
    const viewCenterY = this.cam.worldView.centerY;

    // Convert dead zone from screen pixels to world units so feel is consistent across zoom levels!
    const dzWorldX = this.deadZoneX / Math.max(0.25, this.cam.zoom);
    const dzWorldY = this.deadZoneY / Math.max(0.25, this.cam.zoom);

    const dx = desiredX - viewCenterX;
    const dy = desiredY - viewCenterY;

    let moveX = 0;
    let moveY = 0;
    if (dx > dzWorldX) moveX = dx - dzWorldX;
    else if (dx < -dzWorldX) moveX = dx + dzWorldX;

    if (dy > dzWorldY) moveY = dy - dzWorldY;
    else if (dy < -dzWorldY) moveY = dy + dzWorldY;

    if (Math.abs(moveX) > 0.1 || Math.abs(moveY) > 0.1) {
      const t = 1 - Math.exp(-CAMERA_FOLLOW_LERP * dt);
      this.focusX = clamp(viewCenterX + moveX * t, 0, MAP_WIDTH);
      this.focusY = clamp(viewCenterY + moveY * t, 0, MAP_HEIGHT);
      this.cam.centerOn(this.focusX, this.focusY);
      this.clampCameraScroll();
    }
  }

  private syncFocusFromCamera(): void {
    this.focusX = this.cam.worldView.centerX;
    this.focusY = this.cam.worldView.centerY;
  }

  private clampCameraScroll(): void {
    const viewW = this.cam.width / Math.max(0.25, this.cam.zoom);
    const viewH = this.cam.height / Math.max(0.25, this.cam.zoom);
    const minScrollX = Math.min(0, (MAP_WIDTH - viewW) * 0.5);
    const minScrollY = Math.min(0, (MAP_HEIGHT - viewH) * 0.5);
    const maxScrollX = Math.max(0, MAP_WIDTH - viewW);
    const maxScrollY = Math.max(0, MAP_HEIGHT - viewH);
    this.cam.scrollX = clamp(this.cam.scrollX, minScrollX, maxScrollX);
    this.cam.scrollY = clamp(this.cam.scrollY, minScrollY, maxScrollY);
  }
}
