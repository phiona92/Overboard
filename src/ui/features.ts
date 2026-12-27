import { Coins, Crown, Droplet, Gauge, Heart, Radiation, Star, Sun, Sword, Wind, Zap } from 'lucide-react';
import type { Feature } from '../domain/table.ts';

export const FEATURE_ICON: Record<Feature, typeof Heart> = {
  life: Heart, cmd: Sword, poison: Droplet, energy: Zap, xp: Star, rad: Radiation, tax: Coins, speed: Gauge, storm: Wind, mono: Crown, day: Sun,
};
