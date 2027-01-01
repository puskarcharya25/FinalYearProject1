import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Field, Notice, SubmitButton, useSubmit } from '../components/form.jsx';
import { Button, DeleteButton, Empty, LoadState, Modal, Page, Panel, SearchBox, Tag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { rupees } from '../lib/format.js';
import { useResource } from '../lib/useResource.js';

function ProductForm({ product, onClose, onSaved }) {
  const { busy, error, fields, onSubmit } = useSubmit(async (body) => {
    await api(product.id ? `/products/${product.id}` : '/products', { method: product.id ? 'PUT' : 'POST', body });
    onSaved();
  });
  return (
    <Modal title={product.id ? 'Edit product' : 'Add product'} onClose={onClose}>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Name" name="name" defaultValue={product.name} placeholder="Green Kurta" error={fields.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price (Rs)" name="price" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={product.price} error={fields.price} />
          <Field label="In stock" name="stock" type="number" min="0" step="1" inputMode="numeric" defaultValue={product.stock} error={fields.stock} />
        </div>
        <SubmitButton busy={busy} busyLabel="Saving…">{product.id ? 'Save changes' : 'Add product'}</SubmitButton>
        {product.id && <DeleteButton label="Delete product" warning="Optimus will stop answering questions about it. It can’t be undone."
          onDelete={async () => { await api(`/products/${product.id}`, { method: 'DELETE' }); onSaved(); }} />}
      </form>
    </Modal>
  );
}

export default function Shop() {
  const { data, error, reload } = useResource('/products');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const shown = data?.items.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const addButton = <Button onClick={() => setEditing({})}><Plus size={17} />Add product</Button>;

  return (
    <Page title="Shop" text="Your products. Optimus uses these to answer questions about price and stock." action={data?.items.length > 0 && addButton}>
      <LoadState error={error} loading={!data} onRetry={reload} />
      {data?.items.length === 0 && <Empty title="No products yet" text="Add what you sell, so customers asking “kati ho?” get an answer right away.">{addButton}</Empty>}
      {data?.items.length > 0 && (
        <>
          <div className="mb-4"><SearchBox label="Search products" value={search} onChange={setSearch} /></div>
          {shown.length === 0 ? <p className="text-muted">No products match “{search}”.</p> : (
            <Panel className="overflow-hidden">
              <table className="w-full text-left">
                <thead className="border-b border-line text-sm text-muted">
                  <tr><th className="px-3 py-3 sm:px-5 font-semibold">Product</th><th className="px-3 py-3 text-right font-semibold">Price</th><th className="px-3 py-3 text-right font-semibold">Stock</th><th className="px-3 py-3 sm:px-5"><span className="sr-only">Edit</span></th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shown.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-3 sm:px-5 font-bold break-words">{p.name}</td>
                      <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{rupees(p.price)}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{p.stock > 0 ? p.stock : <Tag tone="danger">Out of stock</Tag>}</td>
                      <td className="px-3 py-3 sm:px-5 text-right"><button onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} className="rounded font-semibold text-brand-deep underline-offset-4 hover:underline">Edit</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </>
      )}
      {editing && <ProductForm product={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </Page>
  );
}
