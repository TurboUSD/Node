// components/NetworkState.tsx: what stands where the network's figures go while they load, or when
// the backend does not answer, instead of a row of zeros. Drawn with turbousd.com's own classes.

export default function NetworkState({ state, onRetry }: { state: 'loading' | 'error'; onRetry: () => void }) {
  return (
    <div className="tc-chrome">
      <div className="panel flex flex-col items-center px-5 py-10 text-center sm:py-12" role="status">
        <span className={`h-2.5 w-2.5 rounded-full ${state === 'loading' ? 'animate-pulse bg-turbo-2' : 'bg-fiat'}`} aria-hidden />
        <p className="mt-4 text-lg font-semibold tracking-tight text-ink">
          {state === 'loading' ? 'Reading the network' : 'The live figures are not available right now'}
        </p>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-ink-2">
          {state === 'loading' ? 'Nodes, blocks and rewards, in a moment.' : 'We could not reach the network\u2019s database. This page tries again every 30 seconds.'}
        </p>
        {state === 'error' ? (
          <button type="button" onClick={onRetry} className="tcx-btn tcx-btn--ghost mt-6">Try again</button>
        ) : null}
      </div>
    </div>
  )
}
