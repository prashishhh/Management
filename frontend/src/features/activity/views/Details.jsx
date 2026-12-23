import { Dialog, Done } from '../../registers/components/Controls';
import { dateTime, humanize, resourceLabel } from '../model/event';
import Snapshot from '../components/Snapshot';
export default function Details({ event, close, history, actor }) {
  return (
    <Dialog title={'Event #' + event.id} close={close}>
      <div className="emp-body">
        <div className="audit-heading">
          <strong>
            {humanize(event.action)} · {resourceLabel(event.resource, event.record_id)}
          </strong>
          <small>{dateTime(event.occurred_at)} NPT</small>
        </div>
        <dl className="emp-details emp-grid">
          <div>
            <dt>Actor</dt>
            <dd>
              {event.actor_name || 'Name not recorded'} · #{event.actor}
            </dd>
          </div>
          <div>
            <dt>Resource</dt>
            <dd>{event.resource}</dd>
          </div>
          {event.reason && (
            <div className="emp-wide">
              <dt>Reason</dt>
              <dd>{event.reason}</dd>
            </div>
          )}
        </dl>
        {event.action === 'export' && (
          <p className="emp-muted">
            This event records report generation. Delivery is unconfirmed.
          </p>
        )}
        <Snapshot event={event} />
      </div>
      <footer className="emp-actions">
        <button className="emp-secondary" onClick={() => actor(event.actor)}>
          Actor history
        </button>
        {event.record_id != null && (
          <button className="emp-secondary" onClick={() => history(event.resource, event.record_id)}>
            Record history
          </button>
        )}
        <Done close={close} />
      </footer>
    </Dialog>
  );
}
