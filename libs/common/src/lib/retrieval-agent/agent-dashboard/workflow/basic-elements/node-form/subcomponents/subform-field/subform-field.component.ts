import { ChangeDetectionStrategy, Component, Input, OnInit, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { JSONSchema4 } from 'json-schema';

import { PaTextFieldModule, PaTogglesModule } from '@guillotinaweb/pastanaga-angular';
import {
  ArrayStringFieldComponent,
  CodeEditorComponent,
  DriverSelectComponent,
  EnumSelectComponent,
  TransportFieldComponent,
} from '../';
import { RulesFieldComponent } from '../../../rules-field/rules-field.component';
import { FieldConfig, FieldConfigService } from '../../field-config.service';
import { FilteredSourceSelectComponent } from '../filtered-source-select/filtered-source-select.component';
import { ModelSelectComponent } from '../model-select/model-select.component';
import { ExpandableTextareaComponent } from '@nuclia/sistema';

export interface RenderableField {
  key: string;
  label: string;
  property: JSONSchema4;
  config: FieldConfig;
  required: boolean;
}

@Component({
  selector: 'app-subform-field',
  templateUrl: './subform-field.component.html',
  styleUrls: ['./subform-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    PaTextFieldModule,
    PaTogglesModule,
    ModelSelectComponent,
    DriverSelectComponent,
    ArrayStringFieldComponent,
    CodeEditorComponent,
    EnumSelectComponent,
    FilteredSourceSelectComponent,
    RulesFieldComponent,
    TransportFieldComponent,
    ExpandableTextareaComponent,
  ],
})
export class SubformFieldComponent implements OnInit {
  @Input() form!: FormGroup;
  @Input() controlName!: string;
  @Input() label!: string;
  @Input() property!: JSONSchema4;
  @Input() required = false;

  private fieldConfigService = inject(FieldConfigService);

  renderableFields: RenderableField[] = [];

  ngOnInit() {
    this.setupRenderableFields();
  }

  private setupRenderableFields(): void {
    if (!this.property.properties) {
      this.renderableFields = [];
      return;
    }

    this.renderableFields = Object.entries(this.property.properties)
      .filter(([key, property]) => !this.fieldConfigService.isFieldIgnored(key, property))
      .map(([key, property]) => {
        const resolvedProperty = this.getPropertySchema(property);
        const config = this.fieldConfigService.getFieldConfig(key, resolvedProperty);

        return {
          key,
          label: property.title || key,
          property: resolvedProperty,
          config,
          required: false,
        };
      });
  }

  // Get the actual schema for a property (resolving anyOf)
  private getPropertySchema(property: any): any {
    if (property.$ref) {
      return {
        ...this.resolveRef(property.$ref),
        ...property,
        $ref: undefined,
        $defs: this.property?.['$defs'],
        type: 'subform',
      };
    }
    if (property.anyOf) {
      // Find the first non-null object reference
      const objRef = property.anyOf.find((t: any) => t.$ref);
      if (objRef) {
        const ref = this.resolveRef(objRef.$ref);
        if (ref.enum) {
          return ref;
        }
        console.error('Cannot handle 2-depth nesting');
        return property;
      }
      // Or return the first non-null type
      const typeObj = property.anyOf.find((t: any) => t.type && t.type !== 'null');
      return typeObj ? { ...typeObj, widget: property?.widget } : property;
    }
    return property;
  }

  get subFormGroup(): FormGroup {
    return this.form.get(this.controlName) as FormGroup;
  }

  getFieldType(field: RenderableField): any {
    return field.config.type || 'text';
  }

  onSubformReady(subform: FormGroup) {
    // The subform is ready, we can perform any additional setup if needed
    console.log('Subform ready for control:', this.controlName, subform);
  }

  // Resolve $ref references to their actual schema definitions
  private resolveRef(ref: string): any {
    // Handle #/$defs/SomeName references
    if (ref.startsWith('#/$defs/')) {
      const defName = ref.replace('#/$defs/', '');

      // First try the current schema
      if (this.property?.['$defs']?.[defName]) {
        return this.property['$defs'][defName];
      }
    }
    return {};
  }
}
