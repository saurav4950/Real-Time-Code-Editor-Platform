import Editor from '@monaco-editor/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronDown, Code2, EyeOff, FileCode2, FilePlus2, MessageCircle, MoreHorizontal, PanelRightClose, PanelRightOpen, Play, Plus, Save, Settings2, Terminal, UsersRound, X } from 'lucide-react'
import { useAuth } from '../state/AuthContext'
import { getProfile, getWorkspace, listMembers, listWorkspaceFiles, createFile as createWorkspaceFile, updateFile, deleteFile as deleteWorkspaceFile, runCode as runWorkspaceCode } from '../lib/data'
import { connectWorkspace } from '../lib/realtime'
import { Avatar } from '../components/shell'
import { Button, Notice, Spinner } from '../components/ui'
import { WorkspaceChat } from '../components/WorkspaceChat'

const channelFor = (id) => `workspace:${id}`
const langFor = (file) => file?.language || 'html'
function initialsFor(member) { return (member.name || member.email || 'U').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() }

export function WorkspacePage() {
  const { workspaceId } = useParams(); const { user } = useAuth(); const navigate = useNavigate()
  const [workspace, setWorkspace] = useState(null); const [role, setRole] = useState('Editor'); const [files, setFiles] = useState([]); const [activeId, setActiveId] = useState(null); const [online, setOnline] = useState([]); const [cursors, setCursors] = useState({}); const [showPreview, setShowPreview] = useState(true); const [showChat, setShowChat] = useState(false); const [showOutput, setShowOutput] = useState(false); const [runResult, setRunResult] = useState(null); const [stdin, setStdin] = useState(''); const [running, setRunning] = useState(false); const [chatUnread, setChatUnread] = useState(false); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [realtimeStatus, setRealtimeStatus] = useState('connecting'); const [error, setError] = useState(''); const [menu, setMenu] = useState(false)
  const editorRef = useRef(null); const monacoRef = useRef(null); const clipboardListenersRef = useRef(null); const decorationRef = useRef([]); const saveTimer = useRef(null); const draftTimer = useRef(null); const cursorTimer = useRef(null); const channelRef = useRef(channelFor(workspaceId)); const socketRef = useRef(null); const activeIdRef = useRef(activeId); const showChatRef = useRef(showChat); const applyingRemoteRef = useRef(false); const remoteContentRef = useRef(null); activeIdRef.current = activeId; showChatRef.current = showChat; const activeFile = files.find(f => f.id === activeId) || files[0]

  useEffect(() => () => {
    const listeners = clipboardListenersRef.current
    if (!listeners) return
    listeners.node.removeEventListener('copy', listeners.copy)
    listeners.node.removeEventListener('cut', listeners.cut)
    listeners.node.removeEventListener('paste', listeners.paste)
  }, [])

  useEffect(() => {
    let live = true
    const channel = channelFor(workspaceId)
    async function load() {
      try {
        const [ws, members, fileRows] = await Promise.all([getWorkspace(workspaceId), listMembers(workspaceId), listWorkspaceFiles(workspaceId)])
        if (!ws) throw new Error('This workspace could not be found, or you do not have access.')
        if (!members.some(m => m.user_id === user.id)) throw new Error('You are not a member of this workspace.')
        if (!live) return
        setWorkspace(ws); setRole(members.find(m => m.user_id === user.id)?.role || 'Editor'); setFiles(fileRows); setActiveId(fileRows[0]?.id || null)
        setLoading(false); setRealtimeStatus('connecting')
        const names = new Map(members.map(m => [m.user_id, m.name]))
        const displayName = (id) => names.get(id) || (id === user.id ? user.name || 'You' : 'Collaborator')
        socketRef.current = connectWorkspace(workspaceId, async (event) => {
          if (event.type === 'presence:snapshot') setOnline(event.members.map(id => ({ id, name: displayName(id) })))
          if (event.type === 'presence:join') { const id = event.member?.presenceId; if (!id) return; if (!names.has(id)) { const p = await getProfile(id).catch(() => null); names.set(id,p?.name || 'Collaborator') }; if (live) setOnline(list => list.some(m => m.id === id) ? list : [...list,{id,name:displayName(id)}]) }
          if (event.type === 'presence:leave') { const id=event.member?.presenceId; setOnline(list=>list.filter(m=>m.id!==id)); setCursors(c=>{const next={...c};delete next[id];return next}) }
          if (event.type === 'cursor' && event.senderId !== user.id) setCursors(c=>({...c,[event.senderId]:{fileId:event.fileId,line:event.line,column:event.column,name:event.name,color:event.color}}))
          if (event.type === 'chat_message' && event.message?.sender_id !== user.id && !showChatRef.current) setChatUnread(true)
          const incoming = event.file
          if ((event.type === 'file_changed' || event.type === 'file_draft_changed') && incoming) {
            setFiles(current => {
              const existing = current.find(file => file.id === incoming.id)
              if (existing?.content === incoming.content && existing?.name === incoming.name) return current
              const next = existing ? current.map(file => file.id === incoming.id ? { ...file, ...incoming } : file) : [...current, incoming]
              return next.sort((a, b) => a.name.localeCompare(b.name))
            })
            // Apply the message to the visible Monaco model immediately. This
            // also handles same-account tabs, which share a sender ID.
            const editor = editorRef.current
            const model = editor?.getModel()
            if (activeIdRef.current === incoming.id && model && editor.getValue() !== incoming.content) {
              const selections = editor.getSelections()
              remoteContentRef.current = incoming.content
              applyingRemoteRef.current = true
              try {
                editor.executeEdits('remote-file-update', [{ range: model.getFullModelRange(), text: incoming.content }])
                if (selections?.length) editor.setSelections(selections)
              } finally {
                applyingRemoteRef.current = false
              }
            }
          } else if (event.type === 'file_deleted' && event.fileId) {
            setFiles(current => current.filter(file => file.id !== event.fileId))
            setActiveId(current => current === event.fileId ? null : current)
          }
        }, status => { if (live) setRealtimeStatus(status) })
        channelRef.current = channel
      } catch (e) { if (live) setError(e.message) } finally { if (live) setLoading(false) }
    }
    void load()
    return () => { live = false; socketRef.current?.close(); clearTimeout(saveTimer.current); clearTimeout(draftTimer.current); clearTimeout(cursorTimer.current) }
  }, [workspaceId, user?.id])

  useEffect(() => {
    const editor = editorRef.current; const monaco = monacoRef.current
    if (!editor || !monaco || !activeFile) return
    const decorations = Object.entries(cursors).filter(([id, c]) => id !== user.id && c.fileId === activeFile.id).map(([id, c]) => ({ range: new monaco.Range(c.line, c.column, c.line, c.column), options: { className: `remote-cursor remote-cursor-${Object.keys(cursors).indexOf(id) % 5}`, beforeContentClassName: `remote-cursor-tag remote-cursor-${Object.keys(cursors).indexOf(id) % 5}`, hoverMessage: { value: c.name || 'Collaborator' }, stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges, description: `cursor-${id}` } }))
    decorationRef.current = editor.deltaDecorations(decorationRef.current, decorations)
  }, [cursors, activeFile?.id, user?.id])

  async function saveFile(id, content) {
    setSaving(true)
    try {
      await updateFile(workspaceId, id, { content })
      // Keep the optimistic editor text: an older save may finish after newer
      // keystrokes have already been entered locally.
      setFiles(rows => rows.map(f => f.id === id ? { ...f, updated_at: new Date().toISOString(), updated_by: user.id } : f))
      setError('')
    } catch (e) { setError(e.message) } finally { setSaving(false) }
  }
  function changeContent(value) {
    if (!activeFile || applyingRemoteRef.current) return
    if (remoteContentRef.current !== null) {
      const remoteContent = remoteContentRef.current
      remoteContentRef.current = null
      if (value === remoteContent) return
    }
    if (value === activeFile.content) return
    setFiles(rows => rows.map(f => f.id === activeFile.id ? { ...f, content: value } : f))
    const draft = { id: activeFile.id, workspace_id: workspaceId, name: activeFile.name, language: activeFile.language, content: value, updated_at: new Date().toISOString(), updated_by: user.id }
    clearTimeout(draftTimer.current)
    draftTimer.current = setTimeout(() => {
      socketRef.current?.send({ type: 'file_draft_changed', file: draft })
    }, 50)
    clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => saveFile(activeFile.id, value), 450)
  }
  function cursorChanged(_, event) {
    if (!activeFile || !event?.position) return
    clearTimeout(cursorTimer.current); cursorTimer.current = setTimeout(() => socketRef.current?.send({ type: 'cursor', fileId: activeFile.id, line: event.position.lineNumber, column: event.position.column, name: user.name || 'Collaborator', color: '#a9d96c' }), 75)
  }
  async function createFile() {
    const type = window.prompt('Choose a file type: html, css, javascript, c, cpp, java, or python', 'javascript')?.toLowerCase()
    const extensions = { html: 'html', css: 'css', javascript: 'js', c: 'c', cpp: 'cpp', java: 'java', python: 'py' }
    if (!type || !extensions[type]) return
    const extension = extensions[type]
    const name = window.prompt('File name', type === 'java' ? 'Main.java' : `new-file.${extension}`)?.trim()
    if (!name) return
    const starters = {
      c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello, world!\\n");\n    return 0;\n}\n',
      cpp: '#include <iostream>\n\nint main() {\n    std::cout << "Hello, world!\\n";\n    return 0;\n}\n',
      java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, world!");\n    }\n}\n',
      python: 'def main():\n    print("Hello, world!")\n\nif __name__ == "__main__":\n    main()\n',
    }
    try { const file = await createWorkspaceFile(workspaceId, { name, language: type, content: starters[type] || '' }); setFiles(rows => [...rows, file]); setActiveId(file.id) } catch (e) { setError(e.message) }
  }
  async function renameFile(file) { const name = window.prompt('Rename file', file.name)?.trim(); if (!name || name === file.name) return; try { await updateFile(workspaceId, file.id, { name }); setFiles(rows => rows.map(f => f.id === file.id ? { ...f, name } : f)) } catch (e) { setError(e.message) } }
  async function deleteFile(file) { if (!window.confirm(`Delete ${file.name}?`)) return; try { await deleteWorkspaceFile(workspaceId, file.id); setFiles(rows => rows.filter(f => f.id !== file.id)); if (activeId === file.id) setActiveId(files.find(f => f.id !== file.id)?.id || null) } catch (e) { setError(e.message) } }
  async function runCode() {
    if (!activeFile || running) return
    setRunning(true); setRunResult(null); setShowOutput(true); setShowPreview(false); setShowChat(false); setError('')
    try {
      const result = await runWorkspaceCode(workspaceId, activeFile.language, editorRef.current?.getValue() ?? activeFile.content ?? '', stdin)
      setRunResult(result)
    } catch (e) { setRunResult({ status: 'Runner error', message: e.message }) }
    finally { setRunning(false) }
  }
  const preview = useMemo(() => {
    const html = files.find(f => f.language === 'html')?.content || ''
    const css = files.filter(f => f.language === 'css').map(f => f.content).join('\n')
    const js = files.filter(f => f.language === 'javascript').map(f => f.content).join('\n')
    const hasWebFiles = files.some(f => ['html', 'css', 'javascript'].includes(f.language))
    const body = hasWebFiles ? html : '<main><h2>Code is ready to edit</h2><p>C, C++, Java, and Python use Monaco syntax highlighting here. The browser preview runs HTML, CSS, and JavaScript files.</p></main>'
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Inter,system-ui,sans-serif;padding:28px;color:#202a2f}button{cursor:pointer}${css}</style></head><body>${body}<script>${js.replace(/<\/script/gi, '<\\/script')}<\/script></body></html>`
  }, [files])
  if (loading) return <Spinner />
  if (!workspace) return <div className="workspace-error"><Notice>{error || 'Workspace unavailable.'}</Notice><Link to="/dashboard">Return to dashboard</Link></div>
  const selectedCursors = Object.entries(cursors).filter(([id, c]) => id !== user.id && c.fileId === activeFile?.id)
  return <div className="editor-page">
    <div className="editor-top"><div className="editor-crumbs"><Link to="/dashboard"><ArrowLeft size={14} /> Workspaces</Link><span>/</span><b>{workspace.name}</b></div><div className="editor-top-actions"><div className="online-cluster"><div className="online-avatars">{online.slice(0, 4).map(m => <span className="avatar avatar-tiny" key={m.id} title={m.name}>{m.id === user.id ? (user.profile?.name || user.name || user.email)[0].toUpperCase() : '·'}</span>)}</div><span className="online-label"><i className="live-dot" style={{ opacity: realtimeStatus === 'connected' ? 1 : .35 }} />{realtimeStatus === 'connected' ? `${online.length} online` : realtimeStatus === 'connecting' ? 'Connecting…' : 'Offline'}</span></div><Link className="editor-people" to={`/workspaces/${workspaceId}/members`}><UsersRound size={15} /> Members</Link><Link className="editor-settings" to={`/workspaces/${workspaceId}/settings`} title="Workspace settings"><Settings2 size={16} /></Link><div className="more-wrap"><button className="editor-settings" onClick={() => setMenu(!menu)}><MoreHorizontal size={17} /></button>{menu && <div className="more-menu"><Link to={`/workspaces/${workspaceId}/members`}><UsersRound size={14} />Manage members</Link><Link to={`/workspaces/${workspaceId}/settings`}><Settings2 size={14} />Workspace settings</Link></div>}</div></div></div>
    <Notice>{error}</Notice>
    <div className={`editor-layout ${showPreview || showChat || showOutput ? '' : 'preview-hidden'}`}>
      <aside className="files-panel"><div className="files-heading"><span>FILES</span><button title="New file" onClick={createFile}><FilePlus2 size={15} /></button></div><div className="file-tree"><small><ChevronDown size={13} /> {workspace.name}</small>{files.map(file => <div key={file.id} className={`file-item ${file.id === activeFile?.id ? 'selected' : ''}`}><button onClick={() => setActiveId(file.id)}><i className={`file-type type-${file.language}`} />{file.name}</button><span className="file-actions"><button title="Rename" onClick={() => renameFile(file)}>···</button><button title="Delete" onClick={() => deleteFile(file)}><X size={12} /></button></span></div>)}<button className="new-file" onClick={createFile}><Plus size={13} />New file</button></div><div className="file-panel-bottom"><span className="live-dot" /> Live collaboration</div></aside>
      <section className="code-panel"><div className="tab-row"><div className="active-tab"><i className={`file-type type-${langFor(activeFile)}`} />{activeFile?.name || 'No file selected'}<button onClick={() => activeFile && deleteFile(activeFile)} title="Close file"><X size={13} /></button></div><div className="tab-actions"><span className={`save-state ${saving ? '' : 'saved'}`}>{saving ? 'Saving…' : <><Save size={12} /> Saved</>}</span><button className="preview-toggle run-code-button" onClick={runCode} disabled={running || !activeFile} title="Run current file"><Play size={14} /><span>{running ? 'Running…' : 'Run'}</span></button><button className={`preview-toggle ${showPreview ? 'selected' : ''}`} onClick={() => { setShowPreview(!showPreview); setShowChat(false); setShowOutput(false) }} title={showPreview ? 'Hide preview' : 'Show preview'}><PanelRightOpen size={15} /><span>Preview</span></button><button className={`preview-toggle ${showChat ? 'selected' : ''} ${chatUnread ? 'chat-unread' : ''}`} onClick={() => { const opening = !showChat; setShowChat(opening); setChatUnread(false); setShowPreview(false); setShowOutput(false) }} title={chatUnread ? 'New chat message' : showChat ? 'Hide chat' : 'Open team chat'}><MessageCircle size={15} /><span>Chat</span>{chatUnread && <i className="chat-unread-dot" aria-label="Unread chat message" />}</button></div></div>
        <div className="monaco-wrap">{activeFile ? <Editor height="100%" language={langFor(activeFile)} value={activeFile.content || ''} onChange={changeContent} onMount={(editor, monaco) => {
          editorRef.current = editor; monacoRef.current = monaco; editor.onDidChangeCursorPosition(cursorChanged)
          const node = editor.getDomNode()
          if (!node) return
          const selectionText = () => { const selection = editor.getSelection(); const model = editor.getModel(); return selection && model && !selection.isEmpty() ? model.getValueInRange(selection) : null }
          const copy = event => { const text = selectionText(); if (text === null || !event.clipboardData) return; event.clipboardData.setData('text/plain', text); event.preventDefault() }
          const cut = event => { const text = selectionText(); const selection = editor.getSelection(); if (text === null || !selection || !event.clipboardData) return; event.clipboardData.setData('text/plain', text); event.preventDefault(); editor.pushUndoStop(); editor.executeEdits('cut', [{ range: selection, text: '', forceMoveMarkers: true }]); editor.pushUndoStop() }
          const paste = event => { const text = event.clipboardData?.getData('text/plain'); const selection = editor.getSelection(); if (text === undefined || text === '' || !selection) return; event.preventDefault(); editor.pushUndoStop(); editor.executeEdits('paste', [{ range: selection, text, forceMoveMarkers: true }]); editor.pushUndoStop() }
          node.addEventListener('copy', copy); node.addEventListener('cut', cut); node.addEventListener('paste', paste)
          clipboardListenersRef.current = { node, copy, cut, paste }
        }} theme="vs-dark" options={{ fontFamily: 'DM Mono, monospace', fontSize: 13, minimap: { enabled: false }, padding: { top: 18 }, scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true, cursorBlinking: 'smooth', lineNumbersMinChars: 3, readOnly: false, domReadOnly: false, contextmenu: true }} /> : <div className="empty-editor"><FileCode2 size={25} /><b>This workspace is ready for a file.</b><button onClick={createFile}>Create your first file <ArrowRight size={14} /></button></div>}
          {selectedCursors.map(([id, c], i) => <span key={id} className={`cursor-presence cursor-color-${i % 5}`} title={c.name}>{c.name}</span>)}
        </div><div className="editor-status"><span><i className="status-dot" /> {saving ? 'Saving changes' : 'All changes saved'}</span><span>{langFor(activeFile)} &nbsp;·&nbsp; UTF-8 &nbsp;·&nbsp; {role}</span></div>
      </section>
      {showPreview && <aside className="preview-panel"><div className="preview-heading"><span>PREVIEW</span><button title="Hide preview" onClick={() => setShowPreview(false)}><EyeOff size={15} /></button></div><div className="preview-browser"><span>● &nbsp;● &nbsp;●</span><div><i /> localhost</div><button title="Refresh preview"><Play size={12} /></button></div><iframe className="preview-frame" title="Live code preview" sandbox="allow-scripts" srcDoc={preview} /><div className="preview-footer"><span className="live-dot" /> Updates as you type</div></aside>}
      {showOutput && <aside className="run-panel"><div className="run-heading"><span><Terminal size={13} /> RUN OUTPUT</span><button title="Close output" onClick={() => setShowOutput(false)}><X size={14} /></button></div><label className="run-input-label">STANDARD INPUT<textarea value={stdin} onChange={e => setStdin(e.target.value.slice(0, 20000))} placeholder="Optional input for your program" rows={3} /></label><div className="run-result-heading"><b>{running ? 'Running code…' : runResult?.status || 'Ready'}</b>{runResult?.time && <small>{runResult.time}s</small>}</div>{runResult?.message && <pre className="run-message">{runResult.message}</pre>}{runResult?.compileOutput && <><small className="run-section-label">COMPILER</small><pre className="run-console">{runResult.compileOutput}</pre></>}{runResult?.stdout && <><small className="run-section-label">OUTPUT</small><pre className="run-console">{runResult.stdout}</pre></>}{runResult?.stderr && <><small className="run-section-label">ERRORS</small><pre className="run-console run-stderr">{runResult.stderr}</pre></>}{!running && !runResult && <p className="run-hint">{activeFile?.language === 'java' ? 'For Java, use public class Main in Main.java and omit any package declaration.' : 'Press Run to execute the current file.'} Code and input are sent to the hosted Judge0 runner.</p>}{runResult && !runResult.stdout && !runResult.stderr && !runResult.compileOutput && !runResult.message && <p className="run-hint">The program finished with no output.</p>}<small className="run-privacy">Hosted runner: source code and input are sent to Judge0.</small></aside>}
      {showChat && <WorkspaceChat workspaceId={workspaceId} user={user} />}
    </div>
  </div>
}
