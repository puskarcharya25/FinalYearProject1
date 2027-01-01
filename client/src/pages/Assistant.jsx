import { SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice, TextArea, useSubmit } from '../components/form.jsx';
import { Button, LoadState, Page, Panel, Switch } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useResource } from '../lib/useResource.js';

const CARE = [
  ['careful', 'Careful', 'Answers only when the question is very close to one you wrote.'],
  ['balanced', 'Balanced', 'A good start for most shops.'],
  ['eager', 'Eager', 'Answers more often, and gets it wrong more often.'],
];

function TryIt() {
  const [chat, setChat] = useState([]);
  const [text, setText] = useState('');
  const [state, setState] = useState({ busy: false, error: '' });
  const log = useRef(null);
  useEffect(() => { log.current.scrollTop = log.current.scrollHeight; }, [chat]);
  const ask = async (event) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    setState({ busy: true, error: '' });
    try {
      const result = await api('/assistant/test', { method: 'POST', body: { message } });
      setChat((c) => [...c, { message, ...result }]);
      setText('');
      setState({ busy: false, error: '' });
    } catch (err) { setState({ busy: false, error: err.message }); }
  };
  return (
    <Panel className="flex flex-col px-5 py-5">
      <h2 className="text-lg font-bold">Try it</h2>
      <p className="text-muted">Write as a customer would. Nothing is sent to anyone.</p>
      <div ref={log} className="my-4 max-h-96 min-h-48 flex-1 space-y-3 overflow-y-auto rounded-xl bg-mist p-3" aria-live="polite">
        {chat.length === 0 && <p className="p-1 text-muted">For example: “delivery kati din lagcha?”</p>}
        {chat.map((c, i) => (
          <div key={i} className="space-y-1">
            <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-sm bg-white px-3 py-2 break-words">{c.message}</p>
            <p className={`ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm px-3 py-2 break-words whitespace-pre-wrap ${c.action === 'reply' ? 'bg-brand text-white' : 'bg-rose-soft'}`}>{c.text}</p>
            <p className="text-right text-sm text-muted">{c.reason}{c.action === 'handover' && (c.needsTicket ? ' Passed to your team with a ticket.' : ' Passed to your team.')}</p>
          </div>
        ))}
      </div>
      {state.error && <Notice>{state.error}</Notice>}
      <form onSubmit={ask} className="flex gap-2">
        <input aria-label="Customer message" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Type a question" className="h-10 min-w-0 flex-1 rounded-full border border-field bg-white px-4" />
        <Button type="submit" disabled={state.busy} aria-label="Ask" className="w-10 px-0!"><SendHorizontal size={17} /></Button>
      </form>
    </Panel>
  );
}

function Settings({ settings, onSave, disabled }) {
  const [saved, setSaved] = useState(false);
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => { setSaved(false); await onSave(body); setSaved(true); });
  return (
    <Panel className="px-5 py-5">
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} onChange={() => setSaved(false)} noValidate>
        <fieldset disabled={disabled} className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-lg font-bold">How sure should Optimus be?</legend>
            {CARE.map(([value, label, text]) => (
              <label key={value} className="flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2 has-checked:bg-brand-soft">
                <input type="radio" name="care" value={value} defaultChecked={settings.care === value} className="mt-1 size-4 accent-brand" />
                <span><span className="block font-semibold">{label}</span><span className="text-muted">{text}</span></span>
              </label>
            ))}
          </fieldset>
          <TextArea label="Greeting" name="greeting" rows={2} defaultValue={settings.greeting} error={fields.greeting} hint="Sent when someone just says hello." />
          <TextArea label="When Optimus can’t answer" name="handover" rows={2} defaultValue={settings.handover} error={fields.handover} hint="Sent once, so customers know a person will reply." />
          <div className="flex items-center gap-4">
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</Button>
            <span role="status" className="text-muted">{saved && 'Settings saved.'}</span>
          </div>
        </fieldset>
      </form>
    </Panel>
  );
}

export default function Assistant() {
  const { workspace } = useAuth();
  const { data, error, reload } = useResource('/assistant');
  const [toggle, setToggle] = useState({ busy: false, error: '' });
  const isOwner = workspace.role === 'owner';
  const save = async (changes) => {
    await api('/assistant', { method: 'PUT', body: { ...data.settings, ...changes } });
    await reload();
  };
  const switchOn = async (enabled) => {
    setToggle({ busy: true, error: '' });
    try { await save({ enabled }); setToggle({ busy: false, error: '' }); } catch (err) { setToggle({ busy: false, error: err.message }); }
  };
  const on = data?.settings.enabled;

  return (
    <Page title="Assistant" text="Optimus answers the easy questions and passes the rest to you.">
      <LoadState error={error || toggle.error} loading={!data} onRetry={reload} />
      {data && (
        <div className="space-y-5">
          {!data.isUp && <Notice>The assistant service isn’t running, so Optimus can’t reply. Run “npm run ai:setup” once, then restart the app.</Notice>}
          <Panel className="flex items-center gap-4 px-5 py-4">
            <div className="flex-1">
              <h2 className="text-lg font-bold">Automatic replies are {on ? 'on' : 'off'}</h2>
              <p className="text-muted">
                {data.answers === 0
                  ? <>Optimus has nothing to answer with yet. <Link to="/knowledge" className="font-semibold text-brand-deep underline">Add your business details</Link> first.</>
                  : `Optimus knows ${data.answers} ${data.answers === 1 ? 'answer' : 'answers'}. In the last 7 days it sent ${data.week.answered} and passed ${data.week.handedOver} to your team.`}
              </p>
            </div>
            <Switch label="Automatic replies" checked={on} disabled={toggle.busy || !isOwner} onChange={switchOn} />
          </Panel>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
            <Settings settings={data.settings} onSave={save} disabled={!isOwner} />
            <TryIt />
          </div>
        </div>
      )}
    </Page>
  );
}
