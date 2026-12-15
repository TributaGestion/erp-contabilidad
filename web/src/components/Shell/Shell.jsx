import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function Shell() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="h-screen w-screen flex bg-bg-deep relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'radial-gradient(circle at 15% 10%, rgb(0 240 255 / 0.06), transparent 35%), radial-gradient(circle at 85% 90%, rgb(112 0 255 / 0.08), transparent 40%)',
      }} />
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
