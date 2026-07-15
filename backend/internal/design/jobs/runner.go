package jobs

import (
	"context"
	"sync"
	"time"
)

// BackgroundRunner ticks design project schedulers on an interval.
type BackgroundRunner struct {
	interval  time.Duration
	listRoots func(ctx context.Context) ([]string, error)
	onTickErr func(error)
	stopCh    chan struct{}
	doneCh    chan struct{}
	startOnce sync.Once
	stopOnce  sync.Once
}

func NewBackgroundRunner(
	interval time.Duration,
	listRoots func(ctx context.Context) ([]string, error),
) *BackgroundRunner {
	if interval <= 0 {
		interval = time.Minute
	}
	return &BackgroundRunner{
		interval:  interval,
		listRoots: listRoots,
		stopCh:    make(chan struct{}),
		doneCh:    make(chan struct{}),
	}
}

func (r *BackgroundRunner) Start(ctx context.Context) {
	r.startOnce.Do(func() {
		go r.loop(ctx)
	})
}

func (r *BackgroundRunner) Stop() {
	r.stopOnce.Do(func() {
		close(r.stopCh)
		<-r.doneCh
	})
}

func (r *BackgroundRunner) loop(ctx context.Context) {
	defer close(r.doneCh)
	ticker := time.NewTicker(r.interval)
	defer ticker.Stop()
	r.tick(ctx)
	for {
		select {
		case <-ctx.Done():
			return
		case <-r.stopCh:
			return
		case <-ticker.C:
			r.tick(ctx)
		}
	}
}

func (r *BackgroundRunner) tick(ctx context.Context) {
	if r.listRoots == nil {
		return
	}
	roots, err := r.listRoots(ctx)
	if err != nil {
		if r.onTickErr != nil {
			r.onTickErr(err)
		}
		return
	}
	now := time.Now().UTC()
	for _, root := range roots {
		sched := NewScheduler(root)
		if err := sched.TickDueAt(ctx, now); err != nil && r.onTickErr != nil {
			r.onTickErr(err)
		}
	}
}
