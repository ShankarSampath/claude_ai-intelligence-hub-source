import { ItemFeed, useItems } from '../components/ItemFeed'
import { LoadError, Loading, PageHead } from '../components/ui'

export default function Papers() {
  const { data, error, loading, retry } = useItems()
  return (
    <>
      <PageHead title="Research papers" intro="Papers on agents, evaluation, memory and voice. Preprints are not peer reviewed. Edited summaries are based on abstracts, so read the paper before you cite a number." section="papers" />
      {error && <div className="mb-4"><LoadError what="papers" error={error} retry={retry} hasData={Boolean(data)} /></div>}
      {loading ? <Loading what="papers" /> : <ItemFeed items={data ?? []} kinds={['paper']} />}
    </>
  )
}
