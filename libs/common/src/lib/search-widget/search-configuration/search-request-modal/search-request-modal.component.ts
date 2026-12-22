import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { SDKService } from '@progress/pdp-app-core';
import { ModalRef, PaButtonModule, PaModalModule, PaTableModule, PaTabsModule } from '@guillotinaweb/pastanaga-angular';
import { TranslatePipe } from '@ngx-translate/core';
import { BadgeComponent, InfoCardComponent } from '@nuclia/sistema';

const OMITTED_HEADERS = new Set(['Authorization', 'x-ndb-client']);

@Component({
  imports: [
    BadgeComponent,
    CommonModule,
    InfoCardComponent,
    PaButtonModule,
    PaModalModule,
    PaTableModule,
    PaTabsModule,
    TranslatePipe,
  ],
  templateUrl: './search-request-modal.component.html',
  styleUrl: './search-request-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchRequestModalComponent {
  private sdk = inject(SDKService);
  url = this.sdk.nuclia.rest.getFullUrl(this.modal.config?.data?.['endpoint'] || '');

  payload = Object.entries(this.modal.config?.data?.['params'] || {})
    .map(([key, value]) => {
      if (typeof value === 'object') {
        return [key, JSON.stringify(value)];
      } else {
        return [key, String(value as string | number | boolean)];
      }
    })
    .reduce((acc, [key, value]) => ({ ...acc, [key]: value }), {} as any);

  headers = Object.entries(this.modal.config?.data?.['headers'] || {})
    .filter(([key]) => !OMITTED_HEADERS.has(key))
    .reduce((acc, [key, value]) => ({ ...acc, [key]: value }), {} as any);

  payloadJson = JSON.stringify(this.modal.config?.data?.['params'] || {}, undefined, 4);
  headersJson = JSON.stringify(this.headers, undefined, 4);
  copied: { [key: string]: boolean } = {};

  payloadFormat: 'tabular' | 'json' = 'tabular';
  headersFormat: 'tabular' | 'json' = 'tabular';
  codeType: 'api' | 'python' = 'api';
  pythonCode = this.getPythonCode(this.url, this.modal.config?.data?.['params'] || {});

  constructor(
    public modal: ModalRef<{ [key: string]: any }>,
    private cdr: ChangeDetectorRef,
  ) {}

  private getPythonCode(endpoint: string, params: { [key: string]: any }): string {
    let method: string;
    if (endpoint.endsWith('/ask')) {
      method = 'ask';
    } else if (endpoint.endsWith('/find')) {
      method = 'find';
    } else {
      method = '';
    }
    if (!method) {
      return 'Unknown method';
    }
    const { query, filters, ...others } = params;
    const otherParams = Object.entries(others).reduce((acc, [key, value]) => {
      let str: string;
      if (typeof value === 'boolean') {
        str = value ? 'True' : 'False';
      } else {
        str = JSON.stringify(value);
      }
      return `${acc}\n    ${key}=${str},`;
    }, '');
    if (endpoint.includes('/slug/')) {
      const slug = endpoint.split('/slug/')[1].split('/')[0];
      return `from nuclia import sdk
resource = sdk.NucliaResource()
resource.get(slug='${slug}')
resource.${method}(
    query="${query || ''}",${otherParams}
)`;
    } else {
      return `from nuclia import sdk
search = sdk.NucliaSearch()
search.${method}(
    query="${query || ''}",${otherParams}
)`;
    }
  }

  copy(data: 'payload' | 'headers') {
    navigator.clipboard.writeText(data === 'payload' ? this.payloadJson : this.headersJson);
    this.copied[data] = true;
    this.cdr.markForCheck();
    setTimeout(() => {
      this.copied[data] = false;
      this.cdr.markForCheck();
    }, 2000);
  }
}
