import { Apple, Atom, Box, Droplet, Gem, Lightbulb, Map, Rocket, Search, Sparkles, Trash2, Wheat } from 'lucide-react';

const icons: Record<string, typeof Gem> = {
  Treasure: Gem, Gold: Gem, Food: Apple, Clue: Search, Blood: Droplet, Map, Powerstone: Lightbulb, Junk: Trash2, Lander: Rocket, Mutagen: Atom, Shard: Sparkles, Wheat,
};

export function Glyph({ name }: { name: string }) {
  const Icon = icons[name] ?? Box;
  return <i className="glyph" data-kind={name} aria-hidden><Icon /></i>;
}
