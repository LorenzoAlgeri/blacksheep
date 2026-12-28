"use client";

import { useId, useState } from "react";
import { useEventRegistration } from "@/hooks/useEventRegistration";
import { Dialog, DialogHeader, DialogContent } from "@/components/dialog";
import { EventRegistrationForm } from "./EventRegistrationForm";
import { RegistrationSuccessDialog } from "./dialogs/RegistrationSuccessDialog";
import { PendingConfirmationDialog } from "./dialogs/PendingConfirmationDialog";
import { AlreadyRegisteredDialog } from "./dialogs/AlreadyRegisteredDialog";
import { NoSubscriberDialog } from "./dialogs/NoSubscriberDialog";
import { GenderRequiredDialog } from "./dialogs/GenderRequiredDialog";
import { PhoneRequiredDialog } from "./dialogs/PhoneRequiredDialog";
import { ContactHelpDialog } from "./ContactHelpDialog";
import type { EventCardData } from "./EventCard";

interface EventRegistrationFlowProps {
  event: EventCardData;
  onClose: () => void;
}

export function EventRegistrationFlow({ event, onClose }: EventRegistrationFlowProps) {
  const titleId = useId();
  const descId = useId();
  const {
    state,
    isSubmitting,
    register,
    registerAndSubscribe,
    submitGender,
    submitPhone,
    dismiss,
  } = useEventRegistration(event.id);
  const [showContactHelp, setShowContactHelp] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");

  function handleClose() {
    dismiss();
    onClose();
  }

  function handleRegister(email: string, emailConfirmation: string) {
    setSubmittedEmail(email);
    register(email, emailConfirmation);
  }

  if (showContactHelp) {
    return (
      <ContactHelpDialog
        open
        onClose={() => setShowContactHelp(false)}
        email={state.kind === "pending_subscriber" ? state.email : ""}
      />
    );
  }

  if (state.kind === "registered") {
    return (
      <RegistrationSuccessDialog
        open
        onClose={handleClose}
        eventTitle={state.eventTitle}
        eventDate={state.eventDate}
        eventVenue={event.venue}
        guestName={state.guestName}
        passUrl={state.passUrl}
      />
    );
  }

  if (state.kind === "pending_subscriber") {
    return (
      <PendingConfirmationDialog
        open
        onClose={handleClose}
        email={state.email}
        onContactHelpClick={() => setShowContactHelp(true)}
      />
    );
  }

  if (state.kind === "already_registered") {
    return (
      <AlreadyRegisteredDialog
        open
        onClose={handleClose}
        eventTitle={state.eventTitle}
        eventDate={state.eventDate}
        passEmailSent={state.passEmailSent}
      />
    );
  }

  if (state.kind === "no_subscriber") {
    return (
      <NoSubscriberDialog
        open
        email={submittedEmail}
        onClose={handleClose}
        onSubmit={(email, name, gender, phone, instagram) =>
          registerAndSubscribe(email, name, gender, phone, instagram)
        }
        isSubmitting={isSubmitting}
      />
    );
  }

  if (state.kind === "pending_confirmation") {
    return (
      <NoSubscriberDialog
        open
        email={submittedEmail}
        onClose={handleClose}
        onSubmit={() => {}}
        submitted
      />
    );
  }

  if (state.kind === "gender_required") {
    return <GenderRequiredDialog open onSubmit={submitGender} onCancel={handleClose} />;
  }

  if (state.kind === "phone_required") {
    return (
      <PhoneRequiredDialog
        open
        onSubmit={submitPhone}
        onCancel={handleClose}
        isSubmitting={isSubmitting}
      />
    );
  }

  // idle | submitting | error — show form dialog
  return (
    <Dialog open onClose={handleClose} ariaLabelledBy={titleId} ariaDescribedBy={descId}>
      <DialogHeader id={titleId}>ENTRA IN LISTA</DialogHeader>
      <DialogContent id={descId}>
        <EventRegistrationForm
          onSubmit={handleRegister}
          isSubmitting={isSubmitting}
          error={state.kind === "error" ? state.message : null}
        />
      </DialogContent>
    </Dialog>
  );
}
