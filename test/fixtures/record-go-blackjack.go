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

	"github.com/yuta-yoshinaga/go_trumpcards/internal/adapter/presenter"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/domain"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/usecase"
)

type step struct {
	Command string          `json:"command"`
	Amount  *int            `json:"amount,omitempty"`
	Out     json.RawMessage `json:"out"`
}
type game struct {
	Deck  []string `json:"deck"`
	Chips int      `json:"chips"`
	Steps []step   `json:"steps"`
	keys  map[string]bool
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func play(r *rand.Rand) game {
	n := 52
	if r.Intn(8) == 0 {
		n = 3 + r.Intn(9)
	}
	type card struct {
		D int  `json:"d"`
		V int  `json:"v"`
		W bool `json:"w"`
	}
	all := []card{}
	for d := 1; d <= 4; d++ {
		for v := 1; v <= 13; v++ {
			all = append(all, card{D: d, V: v})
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
	switch r.Intn(9) { // deal order: player, dealer, player, dealer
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
	}
	all = all[:n]
	names := map[int]string{1: "s", 2: "c", 3: "h", 4: "d"}
	g := game{Chips: 1000, keys: map[string]bool{}}
	for _, c := range all {
		g.Deck = append(g.Deck, names[c.D]+strconv.Itoa(c.V))
	}
	if r.Intn(4) == 0 {
		g.Chips = []int{0, 5, 10, 20, 30, 55, 100}[r.Intn(7)]
	}
	bj := domain.NewDefaultBlackJack()
	bj.GetPlayer().SetChips(g.Chips)
	raw, err := json.Marshal(bj)
	must(err)
	m := map[string]any{}
	must(json.Unmarshal(raw, &m))
	m["tc"] = map[string]any{"dk": all, "dc": 0, "dn": n}
	raw, err = json.Marshal(m)
	must(err)
	it, err := usecase.RestoreBlackJackInteractor(raw, new(presenter.BlackJackWebPresenter))
	must(err)
	phase := 1
	do := func(cmd string, amount *int) {
		a := 0
		if amount != nil {
			a = *amount
		}
		var out string
		switch cmd {
		case "reset":
			out = it.Reset()
		case "bet":
			out = it.Bet(a, 0, 0, 0)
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
		case "log":
			out = it.ActionLog()
		}
		g.Steps = append(g.Steps, step{cmd, amount, json.RawMessage(out)})
		if cmd == "log" {
			g.keys[fmt.Sprint("log", phase == 5)] = true
			return
		}
		var o struct {
			Phase, DoubleDownBlock int
			Message, MessageCode   string
			SurrenderRule          int
			Hands                  []struct {
				Doubled, Busted, IsBlackJack, Surrendered, CanSplit bool
				Result                                              *int
			}
		}
		must(json.Unmarshal([]byte(out), &o))
		g.keys[fmt.Sprintf("%s %d>%d %s", cmd, phase, o.Phase, o.Message)] = true
		g.keys[fmt.Sprintf("block %d hands %d", o.DoubleDownBlock, len(o.Hands))] = true
		for _, h := range o.Hands {
			if h.Result != nil {
				g.keys[fmt.Sprintf("end r%d dbl%v bust%v bj%v sur%v split%v", *h.Result, h.Doubled, h.Busted, h.IsBlackJack, h.Surrendered, len(o.Hands) > 1)] = true
			}
		}
		phase = o.Phase
	}
	remaining := func() int {
		s, err := it.Snapshot()
		must(err)
		var j struct{ Tc struct{ Dc, Dn int } }
		must(json.Unmarshal(s, &j))
		return (j.Tc.Dn - j.Tc.Dc) * 100 / j.Tc.Dn
	}
	num := func(v ...int) *int { x := v[r.Intn(len(v))]; return &x }
	if r.Intn(2) == 0 {
		do("reset", nil)
	}
	other := []string{"hit", "stand", "doubledown", "split", "insurance", "declineinsurance", "surrender", "earlysurrender", "declineearlysurrender", "bet", "setsurrenderrule", "log"}
	for i := 0; i < 40; i++ {
		cmd := ""
		if r.Intn(9) == 0 {
			cmd = other[r.Intn(len(other))]
		} else {
			switch phase {
			case 1:
				cmd = []string{"bet", "bet", "bet", "setsurrenderrule"}[r.Intn(4)]
			case 3:
				cmd = []string{"insurance", "declineinsurance"}[r.Intn(2)]
			case 4:
				cmd = []string{"hit", "hit", "stand", "doubledown", "split", "split", "surrender"}[r.Intn(7)]
			case 5:
				do("log", nil)
				if remaining() < 26 || r.Intn(3) == 0 { // a fresh deck would be random
					return g
				}
				cmd = "reset"
			case 6:
				cmd = []string{"earlysurrender", "declineearlysurrender"}[r.Intn(2)]
			}
		}
		switch cmd {
		case "bet":
			if r.Intn(8) == 0 {
				do(cmd, num(0, 5, 15, 10010, 10000, -10))
			} else {
				do(cmd, num(10, 20, 30, 50, 100, 250, 500))
			}
		case "setsurrenderrule":
			do(cmd, num(0, 1, 1, 2, 3))
		default:
			do(cmd, nil)
		}
	}
	return g
}

// write stores the fields that every answer shares once, as "base".
func write(name string, games []game) {
	fields := func(raw []byte) map[string]json.RawMessage {
		m := map[string]json.RawMessage{}
		must(json.Unmarshal(raw, &m))
		return m
	}
	it := usecase.NewBlackJackInteractor(domain.NewDefaultBlackJack(), new(presenter.BlackJackWebPresenter))
	base := fields([]byte(it.Reset()))
	f, err := os.Create(name)
	must(err)
	w := bufio.NewWriter(f)
	b, err := json.Marshal(base)
	must(err)
	fmt.Fprintf(w, "{\n\"base\": %s,\n\"games\": [\n", b)
	for i, g := range games {
		steps := make([]step, len(g.Steps))
		for j, s := range g.Steps {
			if s.Command != "log" {
				m := fields(s.Out)
				for k, v := range base {
					if string(m[k]) == string(v) {
						delete(m, k)
					}
				}
				s.Out, err = json.Marshal(m)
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
	r := rand.New(rand.NewSource(20270101))
	var all, picked []game
	for i := 0; i < 6000; i++ {
		all = append(all, play(r))
	}
	seen := map[string]bool{}
	count := map[string]int{}
	for _, g := range all {
		for k := range g.keys {
			count[k]++
		}
	}
	for { // the game that adds the most unseen behaviour per step
		best, score := -1, 0.0
		for i, g := range all {
			n := 0
			for k := range g.keys {
				if !seen[k] && count[k] >= 3 {
					n++
				}
			}
			if s := float64(n) / float64(len(g.Steps)+4); s > score {
				best, score = i, s
			}
		}
		if best < 0 {
			break
		}
		for k := range all[best].keys {
			seen[k] = true
		}
		picked = append(picked, all[best])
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
	fmt.Println("picked", len(picked), "of", len(all))
}
