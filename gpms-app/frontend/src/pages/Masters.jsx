import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Pencil, Plus } from 'lucide-react'
import { api, useApi } from '../api.js'
import { useAuth } from '../auth.jsx'
import { UNITS } from '../constants.js'
import { Badge, Button, Card, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Table } from '../components/ui.jsx'

// Field lists follow "Master Data and Tech Stack for MARS.docx". Keys match the API.
const MASTERS = {
  materials: {
    label: 'Material / Item',
    fields: [
      { key: 'code', label: 'Material Code', required: true },
      { key: 'hsnCode', label: 'HSN/SAC Code' },
      { key: 'uom', label: 'Unit of Measure', options: UNITS, required: true },
      { key: 'category', label: 'Category', options: ['Raw Material', 'Packaging', 'Finished Goods', 'Scrap', 'Spares'], required: true },
      { key: 'defaultRate', label: 'Default Rate (₹)', type: 'number' },
    ],
    columns: ['code', 'hsnCode', 'uom', 'category', 'defaultRate'],
  },
  vendors: {
    label: 'Vendor',
    fields: [
      { key: 'code', label: 'Vendor Code', required: true },
      { key: 'name', label: 'Vendor Name', required: true },
      { key: 'gstin', label: 'GSTIN', upper: true, hint: 'e.g. 36AABCB1234F1Z5' },
      { key: 'vendorType', label: 'Vendor Type', options: ['Supplier', 'Transporter', 'Logistics'], required: true },
      { key: 'contactPerson', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'address', label: 'Address' },
    ],
    columns: ['code', 'name', 'gstin', 'vendorType', 'contactPerson', 'phone'],
  },
  contractors: {
    label: 'Contractor',
    fields: [
      { key: 'code', label: 'Contractor Code', required: true },
      { key: 'name', label: 'Name', required: true },
      { key: 'firmName', label: 'Firm / Company Name' },
      { key: 'contactPerson', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'idProof', label: 'ID Proof / License' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'firmName', 'contactPerson', 'idProof', 'validTo'],
  },
  'sub-contractors': {
    label: 'Sub-Contractor',
    fields: [
      { key: 'code', label: 'Sub-Contractor Code', required: true },
      { key: 'name', label: 'Name', required: true },
      { key: 'parentContractorId', label: 'Parent Contractor', required: true, lookup: 'contractors' },
      { key: 'phone', label: 'Contact details' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'parentContractorName', 'phone', 'validTo'],
  },
  'service-vendors': {
    label: 'Service Vendor',
    fields: [
      { key: 'code', label: 'Service Vendor Code', required: true },
      { key: 'name', label: 'Name', required: true },
      { key: 'serviceType', label: 'Service Type', options: ['AMC', 'Housekeeping', 'Canteen', 'Security', 'Pest Control', 'Other'] },
      { key: 'phone', label: 'Contact details' },
      { key: 'validFrom', label: 'Valid From', type: 'date' },
      { key: 'validTo', label: 'Contract Valid Till', type: 'date', required: true },
    ],
    columns: ['code', 'name', 'serviceType', 'phone', 'validTo'],
  },
}

const COLUMN_LABELS = { parentContractorName: 'Parent Contractor' }

export default function Masters() {
  const { toast } = useAuth()
  const { kind = 'materials' } = useParams()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState(null)
  const [errors, setErrors] = useState({})
  const cfg = MASTERS[kind]
  const list = useApi(`/masters/${kind}`)
  const contractors = useApi(kind === 'sub-contractors' ? '/masters/contractors?active=true' : null)
  const rows = (list.data?.data || []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()))
  const today = new Date().toISOString().slice(0, 10)

  const save = async () => {
    const body = Object.fromEntries(cfg.fields.map((fl) => [fl.key, edit[fl.key] === '' || edit[fl.key] === undefined ? null : fl.type === 'number' || fl.lookup ? Number(edit[fl.key]) : edit[fl.key]]))
    if (kind === 'vendors') {
      body.gstinList = (edit.gstinList || []).filter((g) => g.gstin && g.gstin.trim())
    }
    try {
      await (edit.id ? api.put(`/masters/${kind}/${edit.id}`, body) : api.post(`/masters/${kind}`, body))
      toast(`${cfg.label} ${edit.id ? 'updated' : 'added'}`)
      setEdit(null)
      list.reload()
    } catch (err) {
      setErrors(err.status === 409 ? { code: 'This code already exists' } : err.fields || {})
      const errList = Object.values(err.fields || {})
      if (errList.length > 0) {
        toast(`Validation error: ${errList[0]}`, 'error')
      } else {
        toast(err.message || 'Failed to save', 'error')
      }
    }
  }

  const toggle = async (r) => {
    try {
      await api.patch(`/masters/${kind}/${r.id}/active`, { isActive: !r.isActive })
      toast(`${r.name || r.description} ${r.isActive ? 'deactivated' : 'activated'}`)
      list.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const addGstinRow = () => {
    setEdit((prev) => ({
      ...prev,
      gstinList: [...(prev.gstinList || []), { gstin: '', state: '', address: '', contactPerson: '', phone: '' }],
    }))
  }

  const updateGstinRow = (idx, field, val) => {
    setEdit((prev) => ({
      ...prev,
      gstinList: (prev.gstinList || []).map((row, i) => (i === idx ? { ...row, [field]: val } : row)),
    }))
  }

  const removeGstinRow = (idx) => {
    setEdit((prev) => ({
      ...prev,
      gstinList: (prev.gstinList || []).filter((_, i) => i !== idx),
    }))
  }

  return (
    <>
      <PageHeader crumbs={['Master Data', cfg.label]} title={`Master Data: ${cfg.label}`} subtitle="Reference lists that feed every gate pass form." actions={<Button icon={Plus} onClick={() => { setErrors({}); setEdit({ gstinList: [] }) }}>Add {cfg.label}</Button>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-3 pb-2">
          <div className="text-sm font-semibold text-slate-700">{cfg.label} List</div>
          <div className="w-full sm:w-64"><Input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <Loading /> : (
          <Table
            compact
            rows={rows}
            columns={[
              ...cfg.columns.map((c) => ({
                key: c,
                label: COLUMN_LABELS[c] || cfg.fields.find((x) => x.key === c).label,
                className: c === 'code' ? 'font-semibold whitespace-nowrap' : '',
                render:
                  c === 'validTo'
                    ? (r) => <span className={`whitespace-nowrap ${r.validTo < today ? 'font-medium text-rose-600' : ''}`}>{r.validTo}{r.validTo < today && ' (expired)'}</span>
                    : c === 'gstin' && kind === 'vendors'
                    ? (r) => (
                        <div className="inline-flex items-center gap-1.5">
                          <span>{r.gstin || '—'}</span>
                          {r.gstinList && r.gstinList.length > 0 && (
                            <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                              +{r.gstinList.length} GST
                            </span>
                          )}
                        </div>
                      )
                    : undefined,
              })),
              { key: 'isActive', label: 'Status', className: 'whitespace-nowrap', render: (r) => <Badge>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
              {
                key: 'act',
                label: '',
                className: 'whitespace-nowrap text-right',
                render: (r) => (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" tone="ghost" icon={Pencil} onClick={() => { setErrors({}); setEdit({ ...r, gstinList: r.gstinList || [] }) }}>Edit</Button>
                    <Button size="sm" tone="secondary" onClick={() => toggle(r)}>{r.isActive ? 'Deactivate' : 'Activate'}</Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Card>

      <Modal open={!!edit} title={`${edit?.id ? 'Edit' : 'Add'} ${cfg.label}`} onClose={() => setEdit(null)} wide footer={<><Button tone="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={save}>Save</Button></>}>
        {edit && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {cfg.fields.map((fl) => (
                <Field key={fl.key} label={fl.label} required={fl.required} error={errors[fl.key]} hint={fl.hint}>
                  {fl.options ? (
                    <Select placeholder="Select" value={edit[fl.key] ?? ''} onChange={(e) => setEdit({ ...edit, [fl.key]: e.target.value })} options={fl.options} />
                  ) : fl.lookup ? (
                    <Select placeholder="Select" value={edit[fl.key] ?? ''} onChange={(e) => setEdit({ ...edit, [fl.key]: e.target.value })} options={(contractors.data?.data || []).map((c) => ({ value: c.id, label: c.name }))} />
                  ) : (
                    <Input type={fl.type || 'text'} value={edit[fl.key] ?? ''} onChange={(e) => setEdit({ ...edit, [fl.key]: fl.upper ? e.target.value.toUpperCase() : e.target.value })} />
                  )}
                </Field>
              ))}
            </div>

            {kind === 'vendors' && (
              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">Additional GSTIN / State Branch Locations</h4>
                    <p className="text-xs text-slate-500">Add branch-specific GSTINs with their corresponding address and contact details.</p>
                  </div>
                  <Button size="sm" tone="secondary" icon={Plus} onClick={addGstinRow}>
                    Add GSTIN
                  </Button>
                </div>

                {(!edit.gstinList || edit.gstinList.length === 0) ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    No additional GSTINs added. If this vendor operates with multiple state GSTINs, click "+ Add GSTIN" above.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {edit.gstinList.map((g, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">GSTIN #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() => removeGstinRow(idx)}
                            className="text-xs text-rose-600 hover:text-rose-800 font-medium"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field
                            label="GSTIN Number *"
                            hint="e.g. 27AABCB1234F1Z1"
                            error={errors[`gstinList.${idx}.gstin`]}
                          >
                            <Input
                              value={g.gstin || ''}
                              onChange={(e) => updateGstinRow(idx, 'gstin', e.target.value.toUpperCase().trim())}
                              placeholder="15-digit GSTIN"
                            />
                          </Field>
                          <Field label="State / Branch Name" hint="e.g. Maharashtra Branch / Pune Unit">
                            <Input
                              value={g.state || ''}
                              onChange={(e) => updateGstinRow(idx, 'state', e.target.value)}
                              placeholder="State or Branch identifier"
                            />
                          </Field>
                          <Field label="Branch Address" className="sm:col-span-2">
                            <Input
                              value={g.address || ''}
                              onChange={(e) => updateGstinRow(idx, 'address', e.target.value)}
                              placeholder="Branch physical address"
                            />
                          </Field>
                          <Field label="Contact Person">
                            <Input
                              value={g.contactPerson || ''}
                              onChange={(e) => updateGstinRow(idx, 'contactPerson', e.target.value)}
                              placeholder="Local contact name"
                            />
                          </Field>
                          <Field label="Phone">
                            <Input
                              value={g.phone || ''}
                              onChange={(e) => updateGstinRow(idx, 'phone', e.target.value)}
                              placeholder="Local phone number"
                            />
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  )
}
