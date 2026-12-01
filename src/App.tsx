import { useGameData } from './data/load'
import { useRoute } from './router'
import { Editor } from './ui/Editor'
import { Home } from './ui/Home'
import { LinkOpen } from './ui/LinkOpen'

const NOTICE =
  'lolplants was created under Riot Games\' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.'

export default function App() {
  const route = useRoute()
  const { data, error } = useGameData()
  return (
    <div className="app">
      <main>
        {error ? (
          <p className="center error">게임 데이터를 불러오지 못했습니다: {error.message}</p>
        ) : !data ? (
          <p className="center muted">게임 데이터를 불러오는 중…</p>
        ) : route.name === 'home' ? (
          <Home data={data} />
        ) : route.name === 'edit' ? (
          <Editor key={route.id} id={route.id} data={data} />
        ) : route.name === 'link' ? (
          <LinkOpen key={route.data} encoded={route.data} data={data} />
        ) : (
          <p className="center">
            없는 페이지입니다. <a href="#/">내 보드로</a>
          </p>
        )}
      </main>
      <footer>{NOTICE}</footer>
    </div>
  )
}
