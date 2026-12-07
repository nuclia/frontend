import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  inject,
  OnInit,
  Output,
} from '@angular/core';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  AccountService,
  DEFAULT_LANG,
  LoginService,
  SentryService,
  SetUserPreferences,
  STFUtils,
  UserService,
} from '@flaps/core';
import {
  PaButtonModule,
  PaIconModule,
  PaPopupModule,
  PaTextFieldModule,
  PaTogglesModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Language, WelcomeUser } from '@nuclia/core';
import { filter, Subject, switchMap, takeUntil } from 'rxjs';

@Component({
  selector: 'nus-profile',
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslatePipe,
    PaTextFieldModule,
    FormsModule,
    ReactiveFormsModule,
    PaTogglesModule,
    PaButtonModule,
    PaIconModule,
    PaPopupModule,
  ],
})
export class ProfileComponent implements OnInit {
  private accountService = inject(AccountService);
  private location = inject(Location);
  private userService = inject(UserService);
  private formBuilder = inject(UntypedFormBuilder);
  private translate = inject(TranslateService);
  private loginService = inject(LoginService);
  private sentryService = inject(SentryService);
  private cdr = inject(ChangeDetectorRef);

  embedded = !!inject(ActivatedRoute).snapshot.data['embedded'];

  @Output() saved = new EventEmitter<void>();

  userPrefs: WelcomeUser | undefined;
  languages = STFUtils.supportedLanguages().map((lang) => ({ label: 'language.' + lang, value: lang }));
  canChangeLanguage = this.accountService.isRagAccount;
  canManageTracking = this.sentryService.canManageTracking;

  profileForm = this.formBuilder.group({
    name: ['', [Validators.required]],
    email: [{ value: '', disabled: true }, [Validators.required, Validators.email]],
    tracking: [this.sentryService.isSentryTrackingEnabled()],
    language: [''],
  });

  profile_validation_messages = {
    name: {
      required: 'validation.name_required',
    },
    email: {
      required: 'validation.required',
      email: 'validation.email',
    },
  };

  get language() {
    return this.profileForm.get('language')?.value || '';
  }

  private unsubscribeAll = new Subject<void>();

  ngOnInit() {
    this.userService.userPrefs
      .pipe(
        filter((prefs) => !!prefs),
        takeUntil(this.unsubscribeAll),
      )
      .subscribe((prefs) => {
        this.userPrefs = prefs;
        this.profileForm.get('language')?.setValue((prefs?.language || DEFAULT_LANG).toLowerCase());
        this.profileForm.get('name')?.setValue(prefs?.name);
        this.profileForm.get('email')?.setValue(prefs?.email);
        this.cdr?.markForCheck();
      });
  }

  goBack() {
    this.location.back();
  }

  save() {
    if (this.profileForm.valid) {
      const payload: SetUserPreferences = {
        name: this.profileForm.value.name,
        email: this.profileForm.value.email,
      };

      if (this.language) {
        payload.language = this.language.toUpperCase() as Language;
      }
      if (this.canManageTracking()) {
        this.sentryService.setSentryTracking(this.profileForm.value.tracking);
      }

      this.loginService
        .setPreferences(payload)
        .pipe(switchMap(() => this.userService.updateWelcome()))
        .subscribe(() => {
          if (this.language) {
            this.translate.use(this.language);
          }
          this.saved.emit();
          if (!this.saved.observed) {
            this.goBack();
          }
        });
    }
  }
}
