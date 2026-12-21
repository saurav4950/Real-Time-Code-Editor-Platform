import { Link } from 'react-router-dom'
import { LoaderCircle, ArrowUpRight } from 'lucide-react'

export function Button({ children, className = '', variant = 'primary', loading = false, ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{loading ? <LoaderCircle className="spin" size={16} /> : children}</button>
}
export function IconLink({ to, children, ...props }) { return <Link to={to} className="icon-link" {...props}>{children}<ArrowUpRight size={14} /></Link> }
export function Field({ label, hint, ...props }) { return <label className="field"><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label> }
export function Notice({ children, type = 'error' }) { return children ? <div className={`notice notice-${type}`}>{children}</div> : null }
export function Spinner() { return <div className="spinner-wrap"><LoaderCircle className="spin" size={24} /></div> }
export function Empty({ icon: Icon, title, children }) { return <div className="empty-state">{Icon && <Icon size={26} />}<h3>{title}</h3><p>{children}</p></div> }
