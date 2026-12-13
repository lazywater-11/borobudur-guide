#!/bin/bash
# Relief-style illustrations of the legend and epic scenes. Style ref = a real Prambanan Ramayana panel photo.
cd "$(dirname "$0")/.."
G=~/.claude/skills/gpt-image-gen/generate.sh
STYLE="Use the attached photo ONLY as a style reference: copy its carving style, the grey weathered volcanic andesite stone, the depth of the bas-relief and the lively way the figures are carved. Create a NEW single wide rectangular bas-relief panel carved in the same 9th-century Javanese Prambanan Hindu temple style, with a simple carved frame. Graceful figures with Javanese crowns, jewellery and sarongs, dynamic poses, trees and palaces stylised the same way. Soft warm raking sunlight from the left, photographed straight-on like a documentation photo. No text, no letters. The panel shows: "
gen(){ for k in 1 2; do [ -f "gen/$1.png" ] && return; $G --edit --image gen/style_ref.png --size 1536x1024 --out "gen/$1.png" --prompt "$STYLE$2"; done; }
gen g_proposal "a powerful young prince with a sword, standing proudly before a beautiful sad princess seated in a palace pavilion with her maids; behind him soldiers and the fallen banner of her defeated father's kingdom."
gen g_night "night scene: a prince sitting in deep meditation while hundreds of small supernatural spirits and giants carry and stack stone blocks, rapidly building rows and rows of pointed Hindu temple towers under a crescent moon and stars."
gen g_rooster "before dawn: village women pounding rice in long wooden mortars with tall pestles, a fire blazing on the eastern side, roosters crowing on a fence, and the spirits fleeing in panic back into the ground among half-built temples."
gen g_stone "the furious prince pointing at the princess, who is turning into a stone statue standing in a temple niche, her lower body already stone; maids weep, the last unfinished temple behind."
gen g_abduct "a golden deer leaping in the forest, a hero prince with a bow chasing it; on the other side a ten-headed demon king seizes a princess and carries her into the sky while a giant eagle-bird king attacks him with its wings."
gen g_lanka "a heroic white monkey warrior with his tail on fire leaping over the roofs of a burning island palace city, demons fleeing, flames carved as stylised curling patterns, the sea with fish at the bottom."
echo DONE
