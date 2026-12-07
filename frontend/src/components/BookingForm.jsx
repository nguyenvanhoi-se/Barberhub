import { useEffect, useState } from 'react';
import { Clock3, Pencil, Plus, Scissors, Trash2 } from 'lucide-react';
import { Empty, Field, Form, Loading, Modal, Notice, SearchBox } from './UI.jsx';
import { Lookup } from './Lookup.jsx';
import { api } from '../services/api.js';
import { fold, localDay, money, today, toOptions } from '../utils/format.js';

const customerLabel = row => `${row.name}${row.phone ? ' · ' + row.phone : ''}`;
const slotLabels = { available: 'Còn trống', full: 'Đã kín', past: 'Đã qua', outside: 'Ngoài ca', selected: 'Đang chọn' };

function ServiceThumb({ service }) {
  return service.image?.url ? <img className="booking-thumb" src={service.image.url} alt="" loading="lazy" />
    : <span className="booking-thumb booking-thumb-icon"><Scissors size={22} /></span>;
}

function ServicePicker({ catalog, services, index, onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const choices = catalog.services.filter(item => (item._id === services[index] || !services.includes(item._id))
    && fold(`${item.name} ${item.description ?? ''}`).includes(fold(query.trim())));
  return <Modal title={index === null ? 'Chọn dịch vụ' : 'Thay dịch vụ'} onClose={onClose}>
    <div className="stack">
      <SearchBox value={query} onChange={setQuery} placeholder="Tìm dịch vụ theo tên" />
      {choices.length ? <div className="service-picker-list">
        {choices.map(service => <button className="service-choice" key={service._id} onClick={() => onSelect(service._id)}>
          <ServiceThumb service={service} /><span><strong>{service.name}</strong><small><Clock3 size={14} /> {service.duration} phút</small></span>
          <strong>{money(service.price)}</strong>
        </button>)}
      </div> : <Empty>Không tìm thấy dịch vụ phù hợp.</Empty>}
    </div>
  </Modal>;
}

export function BookingForm({ catalog, initial, onDone, onClose, desk = false, walkin = false }) {
  const editing = Boolean(initial?._id);
  const fixedServices = editing && ['paid', 'review'].includes(initial.payment?.status);
  const [services, setServices] = useState(initial?.services?.map(item => String(item.service)) || []);
  const [preferredBarber, setBarber] = useState(initial?.barber?._id || initial?.barber || '');
  const [customer, setCustomer] = useState('');
  const [day, setDay] = useState(initial?.start ? localDay(initial.start) : '');
  const [slot, setSlot] = useState('');
  const [picker, setPicker] = useState(null);
  const [onlyFree, setOnlyFree] = useState(false);
  const [retry, setRetry] = useState(0);
  const [requestId] = useState(() => crypto.randomUUID());
  const [lookup, setLookup] = useState({ key: '', slots: [], error: '' });

  const selected = services.map(key => {
    const entry = catalog.services.find(service => service._id === key);
    const saved = initial?.services?.find(line => String(line.service) === key);
    return fixedServices || !entry ? { ...entry, ...saved, _id: key } : entry;
  });
  const needed = selected.flatMap(service => service.components?.length ? service.components : [service._id]);
  const availableBarbers = catalog.barbers.filter(person => needed.every(key => person.skills.includes(key)));
  const barber = availableBarbers.some(person => person._id === preferredBarber) ? preferredBarber : '';
  const duration = selected.reduce((sum, service) => sum + (service.duration || 0), 0);
  const price = selected.reduce((sum, service) => sum + (service.price || 0), 0);
  const availabilityKey = !walkin && day && services.length
    ? JSON.stringify({ day, serviceIds: services, barberId: barber, ...(editing && { appointmentId: initial._id }) }) : '';
  const current = availabilityKey && lookup.key === availabilityKey;
  const validSlot = current && lookup.slots.some(item => item.time === slot && item.status === 'available');

  useEffect(() => {
    if (!availabilityKey) return;
    const controller = new AbortController();
    api.post('/appointments/availability', JSON.parse(availabilityKey), { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setLookup({ key: availabilityKey, slots: data.slots, error: '' });
      }).catch(error => {
        if (!controller.signal.aborted) setLookup({ key: availabilityKey, slots: [], error: error.message });
      });
    return () => controller.abort();
  }, [availabilityKey, retry]);

  const visibleSlots = current ? lookup.slots.filter(item => !onlyFree || item.status === 'available') : [];
  function editServices(key) {
    const index = picker.index;
    setServices(index === null ? [...services, key] : services.map((service, pos) => pos === index ? key : service));
    setPicker(null);
  }

  return <div className={onClose ? '' : 'panel booking-form'}>
    <Form onClose={onClose} label={walkin ? 'Đưa vào hàng đợi' : editing ? 'Lưu lịch mới' : 'Xác nhận đặt lịch'}
      onSave={async data => {
        if (!services.length) throw new Error('Hãy chọn ít nhất một dịch vụ.');
        if (!walkin && !validSlot) throw new Error('Hãy chọn ngày và giờ còn trống.');
        const payload = { serviceIds: services, barberId: barber, customerId: customer, customerName: data.get('customerName'),
          day, time: slot, note: data.get('note') || '', requestId };
        try {
          const result = editing ? await api.patch(`/appointments/${initial._id}/schedule`, payload)
            : await api.post(walkin ? '/appointments/walk-ins' : '/appointments', payload);
          onDone(result);
        } catch (error) {
          // Lịch có thể vừa được giữ ở phiên khác khi khách bấm xác nhận.
          setRetry(value => value + 1);
          throw error;
        }
      }}>
      {desk && !editing && <>
        <Lookup path="/customers" label="Khách hàng" value={customer} onChange={setCustomer} itemLabel={customerLabel} required={!walkin} />
        {walkin && !customer && <Field label="Tên khách trực tiếp" name="customerName" required maxLength={100} />}
      </>}
      <fieldset className="booking-services"><legend>Dịch vụ</legend>
        {selected.map((service, index) => <div className="booking-line" key={service._id}>
          <ServiceThumb service={service} /><div><strong>{service.name || 'Dịch vụ đã ngừng cung cấp'}</strong>
            <small>{money(service.price)} · {service.duration || 0} phút</small></div>
          {!fixedServices && <div className="row-actions">
            <button type="button" className="icon-button" aria-label={`Thay dịch vụ ${service.name}`} onClick={() => setPicker({ index })}><Pencil size={18} /></button>
            <button type="button" className="icon-button remove-service" aria-label={`Xóa dịch vụ ${service.name}`}
              onClick={() => setServices(services.filter(key => key !== service._id))}><Trash2 size={18} /></button>
          </div>}
        </div>)}
        {fixedServices ? <p className="field-hint">Bạn có thể đổi ngày, giờ và thợ cho lịch đang đối soát hoặc đã thanh toán.</p>
          : <button className="choose-service" type="button" onClick={() => setPicker({ index: null })}>
            <Plus size={21} />{services.length ? 'Thêm dịch vụ' : 'Chọn dịch vụ'}
          </button>}
      </fieldset>
      <div className="form-grid">
        <Field label="Thợ cắt tóc" type="select" value={barber} options={toOptions(availableBarbers)}
          placeholder={walkin ? 'Phân công sau' : 'Thợ bất kỳ phù hợp'} onChange={event => { setBarber(event.target.value); setSlot(''); }} />
        {!walkin && <Field label="Ngày hẹn" type="date" min={today()} required value={day}
          onChange={event => { setDay(event.target.value); setSlot(''); }} />}
      </div>
      {!walkin && <div className="stack">
        <div className="slot-heading"><strong>Giờ hẹn</strong>
          <button type="button" className="button secondary small" disabled={!availabilityKey} aria-pressed={onlyFree}
            onClick={() => setOnlyFree(value => !value)}><Clock3 size={16} />{onlyFree ? 'Xem tất cả giờ' : 'Xem giờ còn trống'}</button></div>
        {!availabilityKey && <p className="field-hint">Chọn dịch vụ và ngày hẹn để xem khung giờ.</p>}
        {availabilityKey && !current && <Loading />}
        {current && lookup.error && <><Notice>{lookup.error}</Notice><button className="button secondary small self-start" type="button"
          onClick={() => { setLookup({ key: '', slots: [], error: '' }); setRetry(value => value + 1); }}>Thử lại</button></>}
        {current && !lookup.error && slot && !validSlot && <Notice kind="info">Khung giờ trước không còn phù hợp. Vui lòng chọn lại.</Notice>}
        {current && !lookup.error && (visibleSlots.length ? <div className="time-slots" aria-label="Khung giờ đặt lịch">
          {visibleSlots.map(item => {
            const picked = validSlot && slot === item.time;
            const status = picked ? 'selected' : item.status;
            return <button type="button" key={item.time} className={`slot-${status}`} aria-pressed={picked}
              disabled={item.status !== 'available'} aria-label={`${item.time} · ${slotLabels[status]}`} onClick={() => setSlot(item.time)}>
              <strong>{item.time}</strong><small>{slotLabels[status]}</small>
            </button>;
          })}
        </div> : <Empty>Không có khung giờ phù hợp. Hãy chọn ngày hoặc thợ khác.</Empty>)}
      </div>}
      <Field label="Ghi chú" name="note" type="textarea" defaultValue={initial?.note || ''} maxLength={500} />
      <div className="booking-summary"><span><Clock3 size={17} /> {duration} phút</span><strong>{money(price)}</strong></div>
    </Form>
    {picker && <ServicePicker catalog={catalog} services={services} index={picker.index} onSelect={editServices} onClose={() => setPicker(null)} />}
  </div>;
}
