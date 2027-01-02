// Records what a game of go_trumpcards answers, for stacked decks and random commands.
// Blackjack and its variants have their own recorder, record-go-blackjack.go.
// To run it, copy this file to cmd/gen/main.go in a copy of go_trumpcards at the commit that
// web/go-screen.json names, and then:
//
//	go run -buildvcs=false ./cmd/gen casinowar picked.json all.json
//
// The first argument is a name in the table `specs`. picked.json is go-<game>.json: the few
// games that together show every recorded behaviour. To record one more game, add it to specs.
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"sort"
	"sync"

	"github.com/yuta-yoshinaga/go_trumpcards/internal/adapter/presenter"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/domain"
	"github.com/yuta-yoshinaga/go_trumpcards/internal/usecase"
)

// session is a game that can be saved, as every interactor of Go can.
type session interface {
	Snapshot() ([]byte, error)
	Reset() string
	ActionLog() string
}

// spec is what the recorder must know about one game.
type spec struct {
	chips   []int // what the player starts with, one of these
	fresh   func(chips int) any
	restore func(raw []byte) (session, error)
	// exec runs any command but reset and log.
	exec func(s session, command string, amount int) string
	// stack changes the order of a shuffled deck, so that rare situations come up often.
	stack func(r *rand.Rand, deck []card)
	// next chooses the next command from the last answer.
	next func(r *rand.Rand, last map[string]any) (command string, amount *int)
	// flags names the behaviours that the last answer shows, besides its command, phase and message.
	flags func(last map[string]any) []string
}

var specs = map[string]spec{
	"casinowar": {
		chips: []int{1000, 1000, 1000, 1000, 0, 5, 10, 20, 30, 100, 150, 20000},
		fresh: func(chips int) any {
			game := domain.NewDefaultCasinoWar()
			game.SetChips(chips)
			return game
		},
		restore: func(raw []byte) (session, error) {
			return usecase.RestoreCasinoWarInteractor(raw, new(presenter.CasinoWarWebPresenter))
		},
		exec: func(s session, command string, amount int) string {
			game := s.(*usecase.CasinoWarInteractor)
			switch command {
			case "bet":
				return game.Bet(amount)
			case "war":
				return game.War()
			case "surrender":
				return game.Surrender()
			}
			panic(command)
		},
		stack: func(r *rand.Rand, deck []card) { // player, dealer, three burnt, player, dealer
			if r.Intn(2) == 0 {
				bring(deck, 1, func(c card) bool { return c.V == deck[0].V })
			}
			if r.Intn(3) == 0 {
				bring(deck, 6, func(c card) bool { return c.V == deck[5].V })
			}
			if r.Intn(4) == 0 {
				bring(deck, r.Intn(2), func(c card) bool { return c.V == 1 })
			}
			if r.Intn(4) == 0 {
				bring(deck, 5+r.Intn(2), func(c card) bool { return c.V == 1 })
			}
		},
		next: func(r *rand.Rand, last map[string]any) (string, *int) {
			command := map[float64]string{1: "bet", 3: []string{"war", "war", "surrender"}[r.Intn(3)], 5: "reset"}[last["phase"].(float64)]
			if r.Intn(8) == 0 {
				command = []string{"bet", "war", "surrender", "reset", "log"}[r.Intn(5)]
			}
			if command != "bet" {
				return command, nil
			}
			amounts := []int{10, 20, 50, 100, 500, 1000, 10, 20, 50, 100, 10000, 10010, 0, 5, 15, -10}
			return command, &amounts[r.Intn(len(amounts))]
		},
		flags: func(last map[string]any) []string {
			value := func(name string) int {
				c, ok := last[name].(map[string]any)
				if !ok {
					return 0
				}
				return int(c["value"].(float64))
			}
			compare := func(name string, a, b int) string {
				return fmt.Sprintf("%s ace %v %v order %v %v", name, a == 1, b == 1, a < b, a == b)
			}
			out := []string{compare("first", value("playerCard"), value("dealerCard"))}
			if value("playerWarCard") > 0 {
				out = append(out, compare("war", value("playerWarCard"), value("dealerWarCard")))
			}
			return out
		},
	},
}

type step struct {
	Command string          `json:"command"`
	Amount  *int            `json:"amount,omitempty"`
	Out     json.RawMessage `json:"out"`
	newDeck bool
}
type game struct {
	Decks []string       `json:"decks"` // the first deck, then each new one
	Chips int            `json:"chips"`
	Steps []step         `json:"steps"`
	keys  map[string]int // the behaviours seen, and after how many steps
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

// bring puts the first card after pos that fits at pos.
func bring(deck []card, pos int, fits func(card) bool) {
	for i := pos; i < len(deck); i++ {
		if fits(deck[i]) {
			deck[pos], deck[i] = deck[i], deck[pos]
			return
		}
	}
}

func deckOf(r *rand.Rand, s spec) []card {
	deck := []card{}
	for d := 1; d <= 4; d++ {
		for v := 1; v <= 13; v++ {
			deck = append(deck, card{D: d, V: v})
		}
	}
	r.Shuffle(len(deck), func(i, j int) { deck[i], deck[j] = deck[j], deck[i] })
	s.stack(r, deck)
	return deck
}

// deal puts the cards into a saved game, as its deck.
func deal(raw []byte, cards []card, s spec) session {
	m := map[string]any{}
	must(json.Unmarshal(raw, &m))
	m["tc"] = shoe{Dk: cards, Dn: len(cards)}
	raw, err := json.Marshal(m)
	must(err)
	it, err := s.restore(raw)
	must(err)
	return it
}

func play(r *rand.Rand, s spec) game {
	first := deckOf(r, s)
	g := game{Chips: s.chips[r.Intn(len(s.chips))], Decks: []string{name(first)}, keys: map[string]int{}}
	raw, err := json.Marshal(s.fresh(g.Chips))
	must(err)
	it := deal(raw, first, s)
	last := map[string]any{"phase": 1.0}
	flag := func(k string) {
		if _, ok := g.keys[k]; !ok {
			g.keys[k] = len(g.Steps)
		}
	}
	do := func(command string, amount *int) {
		if command == "log" {
			g.Steps = append(g.Steps, step{Command: command, Out: json.RawMessage(it.ActionLog())})
			flag(fmt.Sprint("log in ", last["phase"]))
			return
		}
		out, made := "", false
		if command == "reset" { // every game deals from a new deck after a reset: stack it as well
			out, made = it.Reset(), true
			raw, err := it.Snapshot()
			must(err)
			cards := deckOf(r, s)
			it = deal(raw, cards, s)
			g.Decks = append(g.Decks, name(cards))
		} else {
			a := 0
			if amount != nil {
				a = *amount
			}
			out = s.exec(it, command, a)
		}
		g.Steps = append(g.Steps, step{command, amount, json.RawMessage(out), made})
		before := last["phase"]
		last = map[string]any{}
		must(json.Unmarshal([]byte(out), &last))
		flag(fmt.Sprint(command, " ", before, ">", last["phase"], " ", last["message"], " ", last["messageCode"]))
		for _, k := range s.flags(last) {
			flag(k)
		}
	}
	for len(g.Steps) < 25 {
		command, amount := s.next(r, last)
		if command == "reset" {
			do("log", nil)
		}
		do(command, amount)
	}
	return g
}

// write stores the first answer of a fresh game as "base", and then for each answer only the
// fields that differ from the answer before it. null marks a field that is gone.
func write(file string, s spec, games []game) {
	fields := func(raw []byte) map[string]json.RawMessage {
		m := map[string]json.RawMessage{}
		must(json.Unmarshal(raw, &m))
		return m
	}
	raw, err := json.Marshal(s.fresh(1000))
	must(err)
	it, err := s.restore(raw)
	must(err)
	base := []byte(it.Reset())
	f, err := os.Create(file)
	must(err)
	w := bufio.NewWriter(f)
	fmt.Fprintf(w, "{\n\"base\": %s,\n\"games\": [\n", base)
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

// pick takes the game that adds the most unseen behaviour per step, up to the last of it, again and again.
func pick(all []game) []game {
	seen := map[string]bool{}
	var picked []game
	for {
		best, score, steps := -1, 0.0, 0
		for i, g := range all {
			n, last := 0, 0
			for k, at := range g.keys {
				if !seen[k] {
					n++
					last = max(last, at)
				}
			}
			if s := float64(n) / float64(last+10); s > score {
				best, score, steps = i, s, last
			}
		}
		if best < 0 {
			return picked
		}
		g := all[best]
		g.Steps = g.Steps[:steps]
		decks := 1
		for _, s := range g.Steps {
			if s.newDeck {
				decks++
			}
		}
		g.Decks = g.Decks[:decks]
		for k, at := range g.keys {
			if at <= steps {
				seen[k] = true
			}
		}
		picked = append(picked, g)
	}
}

func main() {
	s, ok := specs[os.Args[1]]
	if !ok {
		panic("unknown game " + os.Args[1])
	}
	all := make([]game, 6000)
	var wg sync.WaitGroup
	const workers = 4
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := w; i < len(all); i += workers {
				all[i] = play(rand.New(rand.NewSource(int64(20270102+i))), s)
			}
		}()
	}
	wg.Wait()
	count := map[string]int{}
	for _, g := range all {
		for k := range g.keys {
			count[k]++
		}
	}
	picked := pick(all)
	write(os.Args[2], s, picked)
	write(os.Args[3], s, all)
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
