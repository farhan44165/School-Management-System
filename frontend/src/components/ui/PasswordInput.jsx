import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({ className = 'w-full px-3 py-2 border rounded-lg', leftIcon = null, ...props }) {
  const [show, setShow] = useState(false);

  return (
    <div className="relative">
      {leftIcon}
      <input
        {...props}
        type={show ? 'text' : 'password'}
        className={`${className} ${leftIcon ? 'pl-9' : ''} pr-9`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        tabIndex={-1}
        title={show ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
