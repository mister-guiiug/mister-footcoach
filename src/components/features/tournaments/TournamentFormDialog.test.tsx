import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useEffect } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useTournaments } from '../../../store/AppContext';
import { I18nProvider } from '../../../i18n';
import type { Tournament } from '../../../types';
import { TournamentFormDialog } from './TournamentFormDialog';

/** Le store tel qu'il est après l'envoi : c'est lui que le formulaire écrit. */
let enregistres: Tournament[] = [];

function Harness({
  editId,
  onClose,
  onSaved,
}: {
  editId?: string;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const tournois = useTournaments();
  useEffect(() => {
    enregistres = tournois;
  }, [tournois]);
  return (
    <TournamentFormDialog
      open
      onClose={onClose}
      onSaved={onSaved}
      tournament={tournois.find(t => t.id === editId)}
    />
  );
}

function monter(props: { editId?: string } = {}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <MemoryRouter>
      <I18nProvider>
        <AppProvider>
          <Harness {...props} onClose={onClose} onSaved={onSaved} />
        </AppProvider>
      </I18nProvider>
    </MemoryRouter>
  );
  return { onClose, onSaved };
}

describe('TournamentFormDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    enregistres = [];
  });

  it('refuse un tournoi sans nom et garde le formulaire ouvert', async () => {
    const { onClose } = monter();
    const avant = enregistres.length;

    await userEvent.click(screen.getByRole('button', { name: 'Créer' }));

    expect(screen.getByText('Le nom est obligatoire.')).toBeInTheDocument();
    expect(enregistres).toHaveLength(avant);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('refuse un tournoi sans équipe participante', async () => {
    const { onClose } = monter();
    await userEvent.type(screen.getByLabelText('Nom du tournoi'), 'Coupe Test');
    // La première équipe est cochée d'office : la retirer n'en laisse aucune.
    await userEvent.click(screen.getByRole('button', { name: 'U13 A' }));

    await userEvent.click(screen.getByRole('button', { name: 'Créer' }));

    expect(
      screen.getByText('Au moins une équipe doit participer.')
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('crée un tournoi du club avec ses équipes invitées, sans entrée vide', async () => {
    const { onClose, onSaved } = monter();
    await userEvent.type(
      screen.getByLabelText('Nom du tournoi'),
      '  Coupe Test '
    );
    await userEvent.click(screen.getByRole('button', { name: 'U13 B' }));
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Organisé par le club' })
    );
    await userEvent.type(
      screen.getByLabelText(/^Équipes invitées/),
      'FC Lyon, , AS Martin '
    );

    await userEvent.click(screen.getByRole('button', { name: 'Créer' }));

    const cree = enregistres.find(t => t.name === 'Coupe Test');
    expect(cree).toMatchObject({
      isOrganizedByClub: true,
      teamIds: ['t1', 't2'],
      invitedTeams: ['FC Lyon', 'AS Martin'],
      status: 'planifie',
    });
    expect(cree?.dateEnd).toBeUndefined();
    expect(onSaved).toHaveBeenCalledWith(cree?.id);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('modifie un tournoi existant sans en créer un second', async () => {
    monter({ editId: 'to1' });
    const avant = enregistres.length;
    const nom = screen.getByLabelText('Nom du tournoi');
    expect(nom).toHaveValue('Tournoi de Printemps U13');

    await userEvent.clear(nom);
    await userEvent.type(nom, 'Tournoi renommé');
    await userEvent.selectOptions(screen.getByLabelText('Statut'), 'termine');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(enregistres).toHaveLength(avant);
    expect(enregistres.find(t => t.id === 'to1')).toMatchObject({
      name: 'Tournoi renommé',
      status: 'termine',
      invitedTeams: ['FC Lyon', 'AS Martin', 'US Ouest'],
    });
  });
});
