import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const HelpDropdown = () => {
  const location = useLocation();
  const isActive = location.pathname === '/help';

  return (
    <Link
      to="/help"
      className={`flex items-center font-bold px-3 py-2 transition-colors rounded ${
        isActive
          ? 'bg-slate-100 dark:bg-white/10 text-teal-700 dark:text-teal-400'
          : 'text-slate-700 hover:bg-slate-100 hover:text-teal-600 dark:text-gray-300 dark:hover:text-white dark:hover:bg-white/5'
      }`}
    >
      Help
    </Link>
  );
};

export default HelpDropdown;
