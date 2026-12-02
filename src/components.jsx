import React, {useEffect,useRef} from 'react';
import {BookOpen,Bookmark,BookMarked,Check,LibraryBig,X,List,BookCopy} from 'lucide-react';
export const genres=['Fiction','Adventure','Mystery','Fantasy','Nonfiction'];
export const conditions=['Like new','Good','Well-loved'];
export const date=value=>value ? new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',year:'numeric'}).format(new Date(value)) : '';
export function Logo(){return <a className="logo" href="#library" aria-label="Folio library home"><img src="/assets/folio.svg" alt=""/><span>Folio<span className="logo-dot">.</span></span></a>}
export function Modal({title,children,close,wide=false}){
  const ref=useRef(null);
  useEffect(()=>{let prev=document.activeElement;const dlg=ref.current;dlg.showModal();const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=overflow;dlg.close();prev?.focus?.();}},[]);
  return <dialog className={'modal '+(wide?'wide':'')} ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current){const r=ref.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}}} aria-label={title}><button className="close icon-button" onClick={close} aria-label="Close dialog"><X size={19}/></button>{children}</dialog>
}
export function Cover({book,small=false}){
  return <span className={'cover '+(small?'small':'')}>{book.cover?<img src={book.cover} alt={book.title+' book cover'} loading="lazy"/>:<span className="plain-cover"><BookOpen/><strong>{book.title}</strong><small>{book.author}</small></span>}</span>
}
export function Availability({book,precise=false}){
  return <span className={'availability '+(!book.available?'unavailable':'')}><i/>{book.available?(precise?book.available+' of '+book.copies+' available':'Available'):'Unavailable'}</span>
}
export function Books({books,list,open,save,saved=[]}){
  if(list) return <div className="book-list">{books.map(b=><div className="list-row" key={b.id}><button className="list-book" onClick={()=>open(b)}><Cover book={b} small/><span><strong>{b.title}</strong><small>{b.author}</small></span></button><span className="list-genre">{b.genre}</span><Availability book={b} precise/><button className={'icon-button '+(saved.includes(b.id)?'marked':'')} onClick={()=>save(b)} aria-label={(saved.includes(b.id)?'Remove bookmark for ':'Bookmark ')+b.title}><Bookmark size={18}/></button></div>)}</div>;
  return <div className="book-grid">{books.map(b=><article className="book-item" key={b.id}><div className="book-stage"><button className="book-button" onClick={()=>open(b)} aria-label={'Open '+b.title}><Cover book={b}/></button><span className="wood-shelf" aria-hidden="true"/></div><div className="book-info"><button onClick={()=>open(b)} className="book-name">{b.title}</button><span className="author">{b.author}</span><Availability book={b}/></div></article>)}</div>
}
export function Empty({title,children,icon:Icon=BookOpen}){return <div className="empty"><span className="empty-icon"><Icon size={28}/></span><h3>{title}</h3>{children}</div>}
export function SectionTitle({title,children,icon:Icon}){return <div className="section-title"><h2>{Icon&&<Icon size={23}/>} {title}</h2>{children}</div>}
export function ViewSwitch({list,setList}){return <div className="switch" aria-label="Collection layout"><button className={!list?'chosen':''} aria-pressed={!list} onClick={()=>setList(false)}><LibraryBig size={16}/> Shelf</button><button className={list?'chosen':''} aria-pressed={list} onClick={()=>setList(true)}><List size={16}/> List</button></div>}
export function Field({label,name,options,...props}){
 return <label className="field"><span>{label}</span>{options?<select name={name} {...props}>{options.map(o=><option key={o}>{o}</option>)}</select>:props.rows?<textarea name={name} {...props}/>:<input name={name} {...props}/>}</label>
}
export function Badge({children}){return <span className="badge">{children}</span>}
