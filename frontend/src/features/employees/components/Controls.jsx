import { useState } from 'react';
import { initials } from '../model/profile';
export function Avatar({ person }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="emp-avatar" aria-hidden="true">
      {person.photo && !failed ? (
        <img
          loading="lazy"
          alt=""
          src={'/api/v1/documents/' + person.photo + '/preview/'}
          onError={() => setFailed(true)}
        />
      ) : (
        initials(person.full_name)
      )}
    </span>
  );
}

export function Status({ person }) {
  const status = person.archived_at ? 'Archived' : person.active ? 'Active' : 'Inactive';
  return <span className={'emp-status ' + status.toLowerCase()}>{status}</span>;
}
