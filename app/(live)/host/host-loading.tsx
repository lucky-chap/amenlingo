export function HostLoading({ message }: { message: string }) {
  return (
    <div className="host-overview host-loading">
      <p role="status" className="connecting">
        {message}
      </p>
      <div className="host-heading" aria-hidden="true">
        <div className="loading-line host-placeholder-title" />
        <div className="loading-line host-placeholder-button" />
      </div>
      <div className="card" aria-hidden="true">
        <div className="loading-line short" />
        <div className="loading-line" />
        <div className="loading-line short" />
      </div>
      <div className="host-cards" aria-hidden="true">
        {[0, 1].map((i) => (
          <div key={i} className="card">
            <div className="loading-line short" />
            <div className="loading-line" />
            <div className="loading-line short" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ArchiveLoading({
  message = "Loading your archived services…",
  more = false,
}: {
  message?: string
  more?: boolean
}) {
  return (
    <div className="host-overview host-loading">
      <p role="status" className="connecting">
        {message}
      </p>
      {Array.from({ length: more ? 1 : 3 }, (_, index) => (
        <div
          className="card archive-placeholder"
          key={index}
          aria-hidden="true"
        >
          <div className="loading-line short" />
          <div className="host-heading">
            <div className="loading-line archive-placeholder-title" />
            <div className="loading-line archive-placeholder-link" />
          </div>
          <div className="loading-line short" />
        </div>
      ))}
    </div>
  )
}
