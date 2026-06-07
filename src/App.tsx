import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from '@/pages/Home';
import WeeklyReportPage from '@/pages/WeeklyReportPage';

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/weekly-report" element={<WeeklyReportPage />} />
      </Routes>
    </Router>
  );
}
