# Rules — Козел (Kozel)

## Card Deck

- 24 cards: ranks 6, 10, J, Q, K, A × 4 suits (clubs ♣, spades ♠, hearts ♥, diamonds ♦).
- Point values per card: A=11, 10=10, K=4, Q=3, J=2, 6=0.
- Total: 120 points (30 per suit).

## Suits & Trumps (12 permanent trumps, no separate kitty)

**Trump order (decreasing)**: 6♣ > Q♣ > Q♠ > Q♥ > Q♦ > J♣ > J♠ > J♥ > J♦ > A♣ > 10♣ > K♣

**isTrump(card)**: true if card.suit === 'clubs' OR card.rank === 'Q' OR card.rank === 'J'.
- All 6♣, Q♣, J♣, A♣, 10♣, K♣ are trumps.
- Q♠, Q♥, Q♦, J♠, J♥, J♦ are also trumps (rank Q or J).
- Remaining cards in ♠♥♦ are **not** trumps.

**Normal suit ranking** (for ♠♥♦, without Q/J): A > 10 > K > 6.

## Deal

- 4 players, teams 0+2 vs 1+3 (seats opposite).
- 6 cards per player, 24 cards total.
- Dealer rotates clockwise each deal.
- **First deal of match**: holder of A♦ leads with A♦.
- **Later deals**: player after dealer leads (dealer + 1 mod 4).
- **Auto-start**: when 4 players join, game phase → 'playing', first deal begins.

## Play Trick

- **A trump is led** (any of the 12 permanent trumps — including Q/J of ♠♥♦,
  not only clubs): must follow with a trump if one is held in hand.
- **A non-trump of ♠♥♦ is led** (ranks 6/10/K/A): must follow that suit with a
  non-trump card of that suit if one is held (Q/J of the led suit are trumps
  and cannot be used to «follow suit»).
- If void in the required category (`must_trump_when_void: false`): may play
  any card (trumping is not obligatory).
- Legality is determined by the **led card itself**, not by its suit: leading
  J♦ forces a trump-follow just like leading 6♣.
- **Queen catch (6♣ catches Q♣)**:
  - If Q♣ already on table and opponent plays 6♣ → deal ends **immediately**.
  - Only the team owning Q♣ receives 4 penalty points («черпак»).
  - Trick points are **discarded** (not awarded).
  - No trigger if 6♣ led, or if same team plays 6♣.
- **Trump wins** if any trump played; highest trump (by TRUMP_ORDER) takes the trick.
- **Led suit wins** if no trump played; highest card in led suit takes the trick.
- Winner of trick leads next trick.

## Scoring (per deal)

1. **After 6 tricks**: sum points for each team (winner takes ALL trick points, not split).
2. **If team ≥61 points**: that team "takes" the deal.
   - Loser's penalty:
     - ≤30 pts → 4 («черпак»).
     - 31–59 pts → 2 («пара»).
3. **If 60:60**: no penalty, both teams' accumulated penalties reset to 0 (draw_60_60: reset_scores).
4. **If queen catch triggered**: penalty 4 directly to Q♣ team, deal ends immediately, no trick points awarded.

## Game End

- Accumulated penalties per team (≥12) → that team "becomes the goat" (game over).
- Dealer rotates clockwise after each deal.

## Redo (redeal) Conditions

- **No Queen**: if a team has zero Queens in their hand → automatic redeal (config: `four_queens_redeal` → auto-redeal).
- **60:60 draw**: resets scores, deal ends, nextDeal() starts new deal.