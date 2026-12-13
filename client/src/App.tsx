import { Navigate, Route, Routes } from 'react-router-dom';
import { About, Privacy, StatsPage, Terms } from './pages/Info';
import { Duel } from './pages/Duel';
import { Home } from './pages/Home';
import { Result } from './pages/Result';
import { useGame } from './state';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Arena />} />
      <Route path="/stats" element={<StatsPage />} />
      <Route path="/about" element={<About />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function Arena() {
  const game = useGame();
  return (
    <div data-view={game.view} data-connected={game.connected ? '1' : '0'} data-streak={game.profile.streak}>
      {game.view === 'duel' && game.duel ? <Duel /> : game.view === 'result' && game.result ? <Result /> : <Home />}
    </div>
  );
}
