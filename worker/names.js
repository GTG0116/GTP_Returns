// Random leaderboard names: two describing words + an animal, e.g. "Speedy Turquoise Otter".
// Players can't type their own, so nothing rude can show up. When adding words, keep them harmless in ANY combination:
// no body, size or skin-color words, and no animals that double as insults or slang.
export const FIRST = `Amazing Brave Bright Bouncy Bubbly Calm Careful Cheerful Clever Cosmic Cozy Curious Daring Dazzling Dizzy Dreamy Eager Epic
  Fancy Fearless Friendly Frosty Gentle Giggly Glowing Graceful Happy Helpful Heroic Honest Jazzy Jolly Jumpy Kind Lively Lucky Magic Mellow
  Mighty Mystic Nimble Noble Peaceful Playful Polite Proud Quick Quiet Quirky Royal Shiny Silly Sleepy Smiling Sneaky Speedy Sunny Super
  Swift Turbo Wise Witty Zany Zippy`.split(/\s+/);
export const SECOND = `Amber Aqua Arctic Autumn Blue Breezy Bronze Cloudy Cobalt Copper Coral Crimson Crystal Desert Diamond Electric Emerald
  Forest Galaxy Golden Green Indigo Island Jade Jungle Lavender Lemon Lilac Lunar Marble Meadow Mint Misty Mountain Neon Ocean Orange Pixel
  Polar Prairie Purple Rainbow River Ruby Sapphire Scarlet Silver Sky Snowy Solar Spring Starry Stormy Summer Teal Thunder Topaz Tropical
  Turquoise Velvet Violet Winter`.split(/\s+/);
export const ANIMAL = `Antelope Armadillo Badger Bison Bunny Caribou Chameleon Cheetah Chipmunk Dolphin Dragonfly Eagle Falcon Ferret
  Firefly Flamingo Fox Gazelle Gecko Giraffe Hamster Hawk Hedgehog Heron Husky Iguana Jaguar Kangaroo Kingfisher Kiwi Koala Lemur Leopard
  Lion Llama Lynx Manatee Meerkat Moose Narwhal Ocelot Octopus Osprey Otter Owl Panda Panther Parrot Penguin Platypus Puffin Quokka
  Raven Salamander Sparrow Starfish Swan Tiger Toucan Turtle Walrus Wolf Wombat Zebra`.split(/\s+/);

const pick = list => list[crypto.getRandomValues(new Uint32Array(1))[0] % list.length];
export const randomName = () => [pick(FIRST), pick(SECOND), pick(ANIMAL)].join(" ");
