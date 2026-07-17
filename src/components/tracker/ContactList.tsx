'use client';

import React, { useState } from 'react';
import { Mail, Phone, Linkedin, Pencil, Trash2, Plus, X } from 'lucide-react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import styles from './ContactList.module.css';

export interface Contact {
  id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
}

interface ContactListProps {
  companyId: string;
  initialContacts: Contact[];
}

export default function ContactList({ companyId, initialContacts }: ContactListProps) {
  const [contactsList, setContactsList] = useState<Contact[]>(initialContacts);
  const [isAdding, setIsAdding] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleStartAdd = () => {
    setName('');
    setRole('');
    setEmail('');
    setPhone('');
    setLinkedinUrl('');
    setError('');
    setIsAdding(true);
    setEditingContact(null);
  };

  const handleStartEdit = (contact: Contact) => {
    setName(contact.name);
    setRole(contact.role || '');
    setEmail(contact.email || '');
    setPhone(contact.phone || '');
    setLinkedinUrl(contact.linkedinUrl || '');
    setError('');
    setEditingContact(contact);
    setIsAdding(false);
  };

  const handleCancel = () => {
    setIsAdding(false);
    setEditingContact(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Contact Name is required');
      return;
    }

    setLoading(true);
    setError('');

    // Prepend protocol to LinkedIn url if missing
    let formattedLi = linkedinUrl.trim();
    if (formattedLi && !/^https?:\/\//i.test(formattedLi)) {
      formattedLi = `https://${formattedLi}`;
    }

    const payload = {
      name: name.trim(),
      role: role.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      linkedinUrl: formattedLi || null,
    };

    try {
      const url = editingContact
        ? `/api/v1/companies/${companyId}/contacts/${editingContact.id}`
        : `/api/v1/companies/${companyId}/contacts`;
      
      const method = editingContact ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        if (editingContact) {
          setContactsList(contactsList.map((c) => (c.id === editingContact.id ? data.contact : c)));
        } else {
          setContactsList([...contactsList, data.contact]);
        }
        setIsAdding(false);
        setEditingContact(null);
      } else {
        setError(data.error?.message || 'Failed to save contact');
      }
    } catch (err) {
      console.error('Contact save error:', err);
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (contactId: string) => {
    if (!confirm('Are you sure you want to remove this contact?')) return;

    try {
      const res = await fetch(`/api/v1/companies/${companyId}/contacts/${contactId}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setContactsList(contactsList.filter((c) => c.id !== contactId));
      } else {
        alert('Failed to delete contact');
      }
    } catch (err) {
      console.error('Contact delete error:', err);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.contactsList}>
        {contactsList.length === 0 && !isAdding && !editingContact && (
          <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
            No contacts recorded.
          </p>
        )}

        {contactsList.map((contact) => (
          <div key={contact.id} className={styles.contactCard}>
            <div className={styles.info}>
              <div className={styles.nameRow}>
                <span className={styles.name}>{contact.name}</span>
                {contact.role && <span className={styles.role}>({contact.role})</span>}
              </div>
              
              <div className={styles.details}>
                {contact.email && (
                  <a href={`mailto:${contact.email}`} className={styles.detailItem} title={contact.email}>
                    <Mail size={12} />
                    <span>Email</span>
                  </a>
                )}
                {contact.phone && (
                  <span className={styles.detailItem} title={contact.phone}>
                    <Phone size={12} />
                    <span>Call</span>
                  </span>
                )}
                {contact.linkedinUrl && (
                  <a href={contact.linkedinUrl} target="_blank" rel="noopener noreferrer" className={styles.detailItem} title="Open LinkedIn Profile">
                    <Linkedin size={12} />
                    <span>LinkedIn</span>
                  </a>
                )}
              </div>
            </div>

            <div className={styles.actions}>
              <button
                onClick={() => handleStartEdit(contact)}
                className={styles.actionBtn}
                title="Edit Contact"
                disabled={loading}
              >
                <Pencil size={13} />
              </button>
              <button
                onClick={() => handleDelete(contact.id)}
                className={`${styles.actionBtn} ${styles.deleteBtn}`}
                title="Delete Contact"
                disabled={loading}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {!isAdding && !editingContact ? (
        <Button variant="secondary" size="sm" onClick={handleStartAdd}>
          <Plus size={14} style={{ marginRight: '4px' }} />
          Add Contact
        </Button>
      ) : (
        <form onSubmit={handleSave} className={styles.form}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className={styles.formTitle}>
              {editingContact ? 'Edit Network Contact' : 'New Network Contact'}
            </span>
            <button onClick={handleCancel} className={styles.actionBtn} type="button">
              <X size={14} />
            </button>
          </div>

          {error && <div style={{ color: 'var(--status-error)', fontSize: 'var(--font-size-xs)' }}>{error}</div>}

          <div className={styles.formGrid}>
            <Input
              label="Name *"
              type="text"
              placeholder="e.g. Jane Miller"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              required
            />

            <Input
              label="Role"
              type="text"
              placeholder="e.g. Technical Recruiter"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={loading}
            />

            <Input
              label="Email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />

            <Input
              label="Phone"
              type="text"
              placeholder="+1-555-0199"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
            />
          </div>

          <Input
            label="LinkedIn URL"
            type="text"
            placeholder="linkedin.com/in/username"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            disabled={loading}
          />

          <div className={styles.formActions}>
            <Button variant="secondary" size="sm" onClick={handleCancel} disabled={loading} type="button">
              Cancel
            </Button>
            <Button variant="primary" size="sm" loading={loading} type="submit">
              Save Contact
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
export { ContactList };
