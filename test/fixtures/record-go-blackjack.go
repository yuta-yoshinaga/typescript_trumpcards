// Records what the Blackjack of go_trumpcards answers, for stacked decks and random commands.
// To run it, copy this file to cmd/gen/main.go in a copy of go_trumpcards at the commit that
// test/engine.test.js names, and then:
//
//	go run -buildvcs=false ./cmd/gen picked.json all.json
//
// picked.json is go-blackjack.json: the few games that together show every recorded behaviour.
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"sort"
	"strconv"
	"sync"

	"github.com/yuta-yoshinaga/go_trumpcards/internal/adapter/controller"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/adapter/presenter"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/domain"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/usecase"
)

type step struct {
	Command string          `json:"command"`
	Amount  *int            `json:"amount,omitempty"`
	Options map[string]any  `json:"options,omitempty"`
	Out     json.RawMessage `json:"out"`
	newDeck bool
}
type game struct {
	Decks     []string       `json:"decks"` // the first deck, then each new one
	DeckCount int            `json:"deckCount"`
	Chips     int            `json:"chips"`
	Steps     []step         `json:"steps"`
	keys      map[string]int // the behaviours seen, and after how many steps
}
type card struct {
	D int  `json:"d"`
	V int  `json:"v"`
	W bool `json:"w"`
}
type shoe struct {
	Dk []card `json:"dk"`
	Dc int    `json:"dc"`
	Dn int    `json:"dn"`
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

// name writes a deck as two letters a card, such as "s1" or "hK".
func name(cards []card) string {
	out := []byte{}
	for _, c := range cards {
		out = append(out, " schd"[c.D], " A23456789TJQK"[c.V])
	}
	return string(out)
}

// stack makes a deck whose first cards often lead to a rare situation.
func stack(r *rand.Rand, decks int) []card {
	all := []card{}
	for i := 0; i < decks; i++ {
		for d := 1; d <= 4; d++ {
			for v := 1; v <= 13; v++ {
				all = append(all, card{D: d, V: v})
			}
		}
	}
	r.Shuffle(len(all), func(i, j int) { all[i], all[j] = all[j], all[i] })
	bring := func(pos int, ok func(card) bool) {
		for i := pos; i < len(all); i++ {
			if ok(all[i]) {
				all[pos], all[i] = all[i], all[pos]
				return
			}
		}
	}
	ace := func(c card) bool { return c.V == 1 }
	ten := func(c card) bool { return c.V >= 10 }
	suit := all[0].D
	switch r.Intn(14) { // deal order with one hand: player, dealer, player, dealer
	case 0: // pair, then more of it
		v := all[0].V
		same := func(c card) bool { return c.V == v }
		bring(2, same)
		bring(4, same)
		bring(5, same)
	case 1: // dealer shows an ace
		bring(1, ace)
	case 2: // dealer natural behind an ace
		bring(1, ace)
		bring(3, ten)
	case 3: // player natural
		bring(0, ace)
		bring(2, ten)
	case 4: // both naturals
		bring(0, ace)
		bring(2, ten)
		bring(1, ten)
		bring(3, ace)
	case 5: // aces to split
		bring(0, ace)
		bring(2, ace)
	case 6: // three of a kind, suited when there are enough decks
		c := all[0]
		same := func(o card) bool { return o.V == c.V && (decks < 4 || o.D == c.D) }
		bring(1, same)
		bring(2, same)
	case 7, 8: // straight, often in one suit
		v := 1 + r.Intn(12)
		one := r.Intn(2) == 0
		for i, pos := range r.Perm(3) {
			want := (v+i-1)%13 + 1
			bring(pos, func(c card) bool { return c.V == want && (!one || c.D == suit) })
		}
	case 9: // dealer shows a six with an ace behind
		bring(1, func(c card) bool { return c.V == 6 })
		bring(3, ace)
	}
	return all
}

func play(r *rand.Rand) game {
	decks := []int{1, 1, 2, 4, 6, 8}[r.Intn(6)]
	first := stack(r, decks)
	if r.Intn(8) == 0 {
		first = first[:3+r.Intn(15)]
	}
	g := game{Chips: 1000, DeckCount: decks, Decks: []string{name(first)}, keys: map[string]int{}}
	if r.Intn(4) == 0 {
		g.Chips = []int{0, 5, 10, 20, 30, 55, 100}[r.Intn(7)]
	}
	bj := domain.NewDefaultBlackJack()
	bj.GetPlayer().SetChips(g.Chips)
	raw, err := json.Marshal(bj)
	must(err)
	var it *usecase.BlackJackInteractor
	load := func(raw []byte, cards []card) {
		m := map[string]any{}
		must(json.Unmarshal(raw, &m))
		m["tc"] = shoe{Dk: cards, Dn: len(cards)}
		m["dc"] = decks
		raw, err := json.Marshal(m)
		must(err)
		it, err = usecase.RestoreBlackJackInteractor(raw, new(presenter.BlackJackWebPresenter))
		must(err)
	}
	load(raw, first)
	inspect := func() ([]byte, string) {
		raw, err := it.Snapshot()
		must(err)
		var j struct{ Tc shoe }
		must(json.Unmarshal(raw, &j))
		return raw, name(j.Tc.Dk)
	}
	deck := g.Decks[0]
	phase := 1
	running := 0
	flag := func(k string, a ...any) {
		k = fmt.Sprintf(k, a...)
		if _, ok := g.keys[k]; !ok {
			g.keys[k] = len(g.Steps)
		}
	}
	// do runs a command. It reports false, and records nothing, where the answer of Go is a known bug.
	do := func(cmd string, amount *int, options map[string]any) bool {
		a := 0
		if amount != nil {
			a = *amount
		}
		opt := func(k string) int { v, _ := options[k].(int); return v }
		var out string
		switch cmd {
		case "reset":
			if len(options) == 0 {
				out = it.Reset()
				break
			}
			var in controller.BlackJackWebInput
			b, err := json.Marshal(options)
			must(err)
			must(json.Unmarshal(b, &in))
			out = it.ResetWithConfig(in.ToConfig())
		case "bet":
			out = it.Bet(a, opt("perfectPairsBet"), opt("twentyOnePlus3Bet"), opt("handCount"))
		case "hit":
			out = it.Hit()
		case "stand":
			out = it.Stand()
		case "doubledown":
			out = it.DoubleDown()
		case "split":
			out = it.Split()
		case "insurance":
			out = it.Insurance()
		case "declineinsurance":
			out = it.DeclineInsurance()
		case "surrender":
			out = it.Surrender()
		case "earlysurrender":
			out = it.EarlySurrender()
		case "declineearlysurrender":
			out = it.DeclineEarlySurrender()
		case "setsurrenderrule":
			out = it.SetSurrenderRule(a)
		case "togglehint":
			out = it.ToggleHint()
		case "setdeckcount":
			out = it.SetDeckCount(a)
		case "togglesoft17":
			out = it.ToggleSoft17()
		case "toggledas":
			out = it.ToggleDAS()
		case "setpenetration":
			out = it.SetDeckPenetration(a)
		case "togglecounting":
			out = it.ToggleCounting()
		case "setcountingsystem":
			out = it.SetCountingSystem(a)
		case "setcpucount":
			out = it.SetCpuPlayerCount(a)
		case "log":
			out = it.ActionLog()
		default:
			panic(cmd)
		}
		if cmd == "log" {
			g.Steps = append(g.Steps, step{Command: cmd, Out: json.RawMessage(out)})
			flag("log %v", phase == 5)
			return true
		}
		type hand struct {
			Doubled, Busted, IsBlackJack, Surrendered, CanSplit, Stood bool
			Result                                                     *int
			Cards                                                      []struct{ Value int }
		}
		var o struct {
			Phase, DoubleDownBlock, CurrentHandIdx  int
			Message, MessageCode                    string
			SurrenderRule, SuggestedAction          int
			RunningCount, CountingSystem, DeckCount int
			CountingEnabled, DealerHitsSoft17       bool
			TrueCount                               float64
			Hands                                   []hand
			CpuPlayers                              []struct {
				Chips, InsuranceBet int
				Hands               []hand
			}
			SideBetResults []struct{ BetType, ResultType int }
		}
		must(json.Unmarshal([]byte(out), &o))
		order := deck
		made := false
		var raw []byte
		if cmd == "reset" {
			raw, order = inspect()
		}
		if order != deck { // a new deck: stack it as well
			made = true
			cards := stack(r, o.DeckCount)
			decks = o.DeckCount
			load(raw, cards)
			deck = name(cards)
			g.Decks = append(g.Decks, deck)
		} else if !o.CountingEnabled && o.RunningCount != running && o.RunningCount != 0 {
			cut("running count changes while counting is off")
			return false
		}
		running = o.RunningCount
		if h := o.Hands[o.CurrentHandIdx]; o.Phase == 4 && (h.Stood || h.Busted || h.Surrendered) {
			cut("stuck on a finished hand")
			return false
		}
		if cmd == "split" && len(o.Hands) > 1 && o.Message == "deck exhausted" {
			cut("a hand from a split is no longer one after another split runs out of cards")
			return false
		}
		g.Steps = append(g.Steps, step{cmd, amount, options, json.RawMessage(out), made})
		if made {
			flag("new deck of %d", o.DeckCount)
		}
		flag("%s %d>%d %s", cmd, phase, o.Phase, o.Message)
		flag("block %d hands %d", o.DoubleDownBlock, len(o.Hands))
		flag("hint %d in %d", o.SuggestedAction, o.Phase)
		if o.Phase == 6 {
			flag("early surrender of hand %d", o.CurrentHandIdx)
		}
		if o.CountingEnabled {
			flag("counting %d in %d", o.CountingSystem, o.Phase)
		}
		for _, s := range o.SideBetResults {
			flag("side bet %d: %d", s.BetType, s.ResultType)
		}
		for _, h := range o.Hands {
			if h.Result != nil {
				flag("end r%d dbl%v bust%v bj%v sur%v split%v h17%v", *h.Result, h.Doubled, h.Busted, h.IsBlackJack, h.Surrendered, len(o.Hands) > 1, o.DealerHitsSoft17)
			}
		}
		for _, c := range o.CpuPlayers {
			flag("cpu hands %d insurance %v phase %d", len(c.Hands), c.InsuranceBet > 0, o.Phase)
			for _, h := range c.Hands {
				flag("cpu dbl%v bust%v bj%v sur%v stood%v empty%v", h.Doubled, h.Busted, h.IsBlackJack, h.Surrendered, h.Stood, len(h.Cards) == 0)
			}
		}
		phase = o.Phase
		return true
	}
	one := func(v ...int) int { return v[r.Intn(len(v))] }
	num := func(v ...int) *int { x := one(v...); return &x }
	settings := []string{"setsurrenderrule", "setdeckcount", "togglesoft17", "toggledas", "setpenetration", "togglehint"}
	config := func() map[string]any {
		m := map[string]any{}
		if r.Intn(2) == 0 {
			m["dealerHitsSoft17"] = r.Intn(2) == 0
		}
		if r.Intn(2) == 0 {
			m["doubleAfterSplit"] = r.Intn(2) == 0
		}
		if r.Intn(2) == 0 {
			m["deckPenetration"] = one(50, 75, 50, 0, 60)
		}
		if r.Intn(2) == 0 {
			m["surrenderRule"] = one(0, 1, 2, 3)
		}
		if r.Intn(3) > 0 {
			m["countingEnabled"] = r.Intn(4) > 0
		}
		if r.Intn(2) == 0 {
			m["countingSystem"] = one(0, 1, 2, 3, 3, 2, 1, 4)
		}
		if r.Intn(3) > 0 {
			m["cpuPlayerCount"] = one(0, 1, 2, 3, 1, 2, 3, 4)
		}
		return m
	}
	settings = append(settings, "togglecounting", "setcountingsystem", "setcpucount")
	if r.Intn(4) > 0 {
		if !do("reset", nil, config()) {
			return g
		}
	}
	if r.Intn(3) > 0 {
		do("togglehint", nil, nil)
	}
	other := append([]string{"hit", "stand", "doubledown", "split", "insurance", "declineinsurance", "surrender", "earlysurrender", "declineearlysurrender", "bet", "log"}, settings...)
	for i := 0; i < 25; i++ {
		cmd := ""
		var options map[string]any
		if r.Intn(10) == 0 {
			cmd = other[r.Intn(len(other))]
		} else {
			switch phase {
			case 1:
				cmd = append([]string{"bet", "bet", "bet", "bet", "bet", "bet", "bet", "bet", "bet"}, settings...)[r.Intn(9+len(settings))]
			case 3:
				cmd = []string{"insurance", "declineinsurance"}[r.Intn(2)]
			case 4:
				cmd = []string{"hit", "hit", "stand", "doubledown", "split", "split", "surrender"}[r.Intn(7)]
			case 5:
				do("log", nil, nil)
				cmd = "reset"
				if r.Intn(4) == 0 {
					options = config()
				}
			case 6:
				cmd = []string{"earlysurrender", "declineearlysurrender"}[r.Intn(2)]
			}
		}
		var amount *int
		switch cmd {
		case "bet":
			amount = num(10, 20, 30, 50, 100, 250, 500)
			if r.Intn(12) == 0 {
				amount = num(0, 5, 15, 10010, 10000, -10)
			}
			options = map[string]any{}
			if r.Intn(2) == 0 {
				options["handCount"] = one(1, 2, 3, 2, 3, 2, 3, 0, 4, -1)
			}
			for _, k := range []string{"perfectPairsBet", "twentyOnePlus3Bet"} {
				if r.Intn(2) == 0 {
					options[k] = one(10, 20, 50, 10, 20, 50, 10, 20, 0, 5, 15, -10, 10010)
				}
			}
		case "setsurrenderrule":
			amount = num(0, 1, 1, 2, 3)
		case "setdeckcount":
			amount = num(1, 2, 4, 6, 8, 3, 0)
		case "setpenetration":
			amount = num(50, 75, 50, 0, 60)
		case "setcountingsystem":
			amount = num(0, 1, 2, 3, 4)
		case "setcpucount":
			amount = num(0, 1, 2, 3, 4)
		}
		if !do(cmd, amount, options) {
			return g
		}
	}
	return g
}

// bugs counts the games cut short before an answer that is a bug in Go.
var bugs = map[string]int{}
var bugsLock sync.Mutex

func cut(why string) {
	bugsLock.Lock()
	defer bugsLock.Unlock()
	bugs[why]++
}

// strategy lists the action for each hand against 2, 3, ... 10 and ace.
func strategy(hitsSoft17 bool) map[string]string {
	rows := map[string]string{}
	add := func(name string, values ...int) {
		hand := domain.NewBlackJackHand()
		for _, v := range values {
			hand.AddCard(domain.NewCard(1, v, false))
		}
		row := ""
		for up := 2; up <= 11; up++ {
			row += strconv.Itoa(int(domain.GetBasicStrategyAction(hand, domain.NewCard(2, (up-1)%10+1, false), hitsSoft17)))
		}
		rows[name] = row
	}
	for v := 1; v <= 13; v++ {
		add(fmt.Sprint(v, " ", v), v, v)
	}
	add("10 13", 10, 13)
	for v := 2; v <= 10; v++ {
		add(fmt.Sprint("1 ", v), 1, v)
	}
	add("1 2 9", 1, 2, 9) // hard 12 with an ace
	add("1 1 4", 1, 1, 4) // soft 16 of three cards
	for total := 5; total <= 11; total++ {
		add(fmt.Sprint("2 ", total-2), 2, total-2)
	}
	for total := 12; total <= 19; total++ {
		add(fmt.Sprint("10 ", total-10), 10, total-10)
	}
	add("5 7 8", 5, 7, 8)
	return rows
}

// write stores the first answer of a fresh game as "base", and then for each answer only the
// fields that differ from the answer before it. null marks a field that is gone.
func write(name string, games []game) {
	fields := func(raw []byte) map[string]json.RawMessage {
		m := map[string]json.RawMessage{}
		must(json.Unmarshal(raw, &m))
		return m
	}
	it := usecase.NewBlackJackInteractor(domain.NewDefaultBlackJack(), new(presenter.BlackJackWebPresenter))
	base := []byte(it.Reset())
	f, err := os.Create(name)
	must(err)
	w := bufio.NewWriter(f)
	tables, err := json.Marshal(map[string]any{"S17": strategy(false), "H17": strategy(true)})
	must(err)
	fmt.Fprintf(w, "{\n\"base\": %s,\n\"strategy\": %s,\n\"games\": [\n", base, tables)
	for i, g := range games {
		steps := make([]step, len(g.Steps))
		last := fields(base)
		for j, s := range g.Steps {
			if s.Command != "log" {
				now := fields(s.Out)
				diff := map[string]json.RawMessage{}
				for k, v := range now {
					if string(last[k]) != string(v) {
						diff[k] = v
					}
				}
				for k := range last {
					if _, ok := now[k]; !ok {
						diff[k] = json.RawMessage("null")
					}
				}
				last = now
				s.Out, err = json.Marshal(diff)
				must(err)
			}
			steps[j] = s
		}
		g.Steps = steps
		b, err := json.Marshal(g)
		must(err)
		if i > 0 {
			fmt.Fprint(w, ",\n")
		}
		w.Write(b)
	}
	fmt.Fprint(w, "\n]\n}\n")
	must(w.Flush())
	must(f.Close())
}

func main() {
	all := make([]game, 6000)
	var wg sync.WaitGroup
	const workers = 4
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := w; i < len(all); i += workers {
				all[i] = play(rand.New(rand.NewSource(int64(20270101 + i))))
			}
		}()
	}
	wg.Wait()
	seen := map[string]bool{}
	count := map[string]int{}
	for _, g := range all {
		for k := range g.keys {
			count[k]++
		}
	}
	var picked []game
	for { // the game that adds the most unseen behaviour per step, up to the last of it
		best, score, steps := -1, 0.0, 0
		for i, g := range all {
			n, last := 0, 0
			for k, at := range g.keys {
				if !seen[k] && count[k] >= 3 {
					n++
					last = max(last, at)
				}
			}
			if s := float64(n) / float64(last+10); s > score {
				best, score, steps = i, s, last
			}
		}
		if best < 0 {
			break
		}
		g := all[best]
		g.Steps = g.Steps[:steps]
		resets := 1
		for _, s := range g.Steps {
			if s.newDeck {
				resets++
			}
		}
		g.Decks = g.Decks[:resets]
		for k, at := range g.keys {
			if at <= steps {
				seen[k] = true
			}
		}
		picked = append(picked, g)
	}
	write(os.Args[1], picked)
	write(os.Args[2], all)
	keys := []string{}
	for k, n := range count {
		keys = append(keys, fmt.Sprintf("%5d %s", n, k))
	}
	sort.Strings(keys)
	for _, k := range keys {
		fmt.Println(k)
	}
	fmt.Println("cut short:", bugs)
	fmt.Println("picked", len(picked), "of", len(all))
}
