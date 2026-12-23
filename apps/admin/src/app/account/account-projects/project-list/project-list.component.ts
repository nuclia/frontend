import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationService } from '@flaps/core';
import { SDKService } from '@progress/pdp-app-core';
import {
  ModalService,
  PaButtonModule,
  PaDropdownModule,
  PaPopupModule,
  PaTableModule,
  PaTooltipModule,
} from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Account, Project } from '@nuclia/core';
import { InfoCardComponent, NsiSkeletonComponent, SisToastService, SpinnerComponent } from '@nuclia/sistema';
import { filter, switchMap, take, tap } from 'rxjs/operators';
import { CreateProjectComponent } from '../create-project/create-project.component';

@Component({
  imports: [
    CommonModule,
    InfoCardComponent,
    PaButtonModule,
    PaDropdownModule,
    PaPopupModule,
    PaTableModule,
    PaTooltipModule,
    NsiSkeletonComponent,
    SpinnerComponent,
    TranslatePipe,
  ],
  templateUrl: './project-list.component.html',
  styleUrl: './project-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectListComponent {
  private toaster = inject(SisToastService);
  private sdk = inject(SDKService);
  private modalService = inject(ModalService);
  private translate = inject(TranslateService);
  private navigation = inject(NavigationService);

  isLoading = signal(false);
  account = signal<Account | undefined>(undefined);
  projects = signal<Project[] | undefined>(undefined);

  constructor() {
    this.initProjects();
  }

  initProjects() {
    this.sdk.currentAccount
      .pipe(
        take(1),
        tap((account) => this.account.set(account)),
        switchMap((account) => this.sdk.nuclia.db.getProjects(account.id)),
      )
      .subscribe((projects) => {
        this.projects.set(projects);
      });
  }

  goToProject(project: Project) {
    this.navigation.navigateExternal(`${this.sdk.getOriginForApp('platform')}/projects/${project.project_id}`);
  }

  createProject() {
    this.modalService
      .openModal(CreateProjectComponent)
      .onClose.pipe(
        filter((data) => !!data),
        tap(() => {
          this.setLoading(true);
        }),
        switchMap((data) => {
          const { zone, ...project } = data;
          return this.sdk.currentAccount.pipe(
            take(1),
            switchMap((account) => this.sdk.nuclia.db.createProject(account.id, project, zone).pipe()),
          );
        }),
      )
      .subscribe({
        next: () => {
          this.initProjects();
          this.setLoading(false);
        },
        error: () => {
          this.toaster.error('account.projects.error-create');
          this.setLoading(false);
        },
      });
  }

  deleteProject(project: Project) {
    const account = this.account();
    if (!account) {
      return;
    }
    this.modalService
      .openConfirm({
        title: this.translate.instant('account.projects.confirm-deletion', { name: project.name }),
        isDestructive: true,
      })
      .onClose.pipe(
        filter((confirmed) => !!confirmed),
        switchMap(() => {
          this.setLoading(true);
          return this.sdk.nuclia.db.deleteProject(account.id, project.project_id, project.zone);
        }),
      )
      .subscribe({
        next: () => {
          this.initProjects();
          this.setLoading(false);
        },
        error: () => {
          this.toaster.error('account.projects.error-delete');
          this.setLoading(false);
        },
      });
  }

  private setLoading(isLoading: boolean): void {
    this.isLoading.set(isLoading);
  }
}
