import styles from '@/styles/ui/pages/article.module.scss'

/** Article skeleton inside the same 720 px column as the loaded page. */
export default function Loading() {
  return (
    <div className={styles.layout} aria-busy="true">
      <div className={styles.main}>
        <div className={styles.skeletonStack}>
          <div className="skeleton" style={{ width: 88, height: 20, borderRadius: 999 }} />
          <div className="skeleton" style={{ width: '90%', height: 40 }} />
          <div className="skeleton" style={{ width: '60%', height: 40 }} />
          <div className="skeleton" style={{ width: '75%', height: 20, marginTop: 8 }} />
          <div className="skeleton" style={{ width: '55%', height: 16, marginTop: 8 }} />
          <div className="skeleton" style={{ width: '100%', height: 240, marginBlock: 24 }} />
          {[100, 95, 100, 88, 92, 100, 75, 98, 85, 100, 60].map((w, i) => (
            <div key={i} className="skeleton" style={{ width: `${w}%`, height: 14 }} />
          ))}
        </div>
      </div>
    </div>
  )
}
