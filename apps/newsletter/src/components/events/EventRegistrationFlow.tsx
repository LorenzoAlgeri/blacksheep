"use client";

import { useId, useState } from "react";
import { currentStep, useEventRegistration } from "@/hooks/useEventRegistration";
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

const DIALOG_DATE = {
  day: new Intl.DateTimeFormat("it-IT", { day: "2-digit", timeZone: "Europe/Rome" }),
  month: new Intl.DateTimeFormat("it-IT", { month: "short", timeZone: "Europe/Rome" }),
  weekday: new Intl.DateTimeFormat("it-IT", { weekday: "short", timeZone: "Europe/Rome" }),
  time: new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }),
};

/** Same parts as the EventCard date block, so the morph lands on matching text. */
function dialogDateParts(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const clean = (s: string) => s.replace(".", "").toUpperCase();
  return {
    day: DIALOG_DATE.day.format(date),
    month: clean(DIALOG_DATE.month.format(date)),
    weekday: clean(DIALOG_DATE.weekday.format(date)),
    time: DIALOG_DATE.time.format(date),
  };
}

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

  // While a call is pending or after it failed, stay on the step the guest
  // was on: the same dialog stays mounted and keeps what they typed.
  const step = currentStep(state);
  const serverError = state.kind === "error" ? state.message : null;
  const dateParts = dialogDateParts(event.event_date);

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
      />
    );
  }

  if (step?.kind === "no_subscriber") {
    return (
      <NoSubscriberDialog
        open
        email={submittedEmail}
        onClose={handleClose}
        onSubmit={(email, name, gender, phone, instagram) =>
          registerAndSubscribe(email, name, gender, phone, instagram)
        }
        isSubmitting={isSubmitting}
        serverError={serverError}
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

  if (step?.kind === "gender_required") {
    return (
      <GenderRequiredDialog
        open
        onSubmit={submitGender}
        onCancel={handleClose}
        isSubmitting={isSubmitting}
        serverError={serverError}
      />
    );
  }

  if (step?.kind === "phone_required") {
    return (
      <PhoneRequiredDialog
        open
        onSubmit={submitPhone}
        onCancel={handleClose}
        isSubmitting={isSubmitting}
        serverError={serverError}
      />
    );
  }

  // idle (also while submitting or after an error from the email form)
  return (
    <Dialog open onClose={handleClose} ariaLabelledBy={titleId} ariaDescribedBy={descId}>
      {/* F14: the card's date block lands here (view-transition-name in
          area-public.css). Outside the h2, so the dialog's name is unchanged. */}
      {dateParts ? (
        <p className="bs-dialog-date">
          <span className="bs-dialog-date__day">{dateParts.day}</span>
          <span className="bs-dialog-date__meta">
            {dateParts.month} · {dateParts.weekday} {dateParts.time}
          </span>
        </p>
      ) : null}
      <DialogHeader id={titleId}>ENTRA IN LISTA</DialogHeader>
      <DialogContent id={descId}>
        <EventRegistrationForm
          onSubmit={handleRegister}
          isSubmitting={isSubmitting}
          error={serverError}
        />
      </DialogContent>
    </Dialog>
  );
}
