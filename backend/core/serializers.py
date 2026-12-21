from rest_framework import serializers


class SingleValueFields:
    # Reject ambiguous scalar fields before DRF takes the last form value.

    def to_internal_value(self, data):
        if hasattr(data, "getlist"):
            repeated = {
                k: "Supply this field once." for k in data if len(data.getlist(k)) != 1
            }
            if repeated:
                raise serializers.ValidationError(repeated)
        return super().to_internal_value(data)


def record_id(value):
    # Django's integer lookup coerces fractional JSON numbers to an integer.
    if (
        isinstance(value, str)
        and value.isascii()
        and value.isdecimal()
        and len(value) <= 19
    ):
        value = int(value)
    if type(value) is not int or not 1 <= value <= 2**63 - 1:
        raise serializers.ValidationError("Expected a positive integer record ID.")
    return value


class RecordRelation(serializers.PrimaryKeyRelatedField):
    def to_internal_value(self, data):
        return super().to_internal_value(record_id(data))


class StrictRecordSerializer(SingleValueFields, serializers.ModelSerializer):
    serializer_related_field = RecordRelation

    def to_internal_value(self, data):
        if hasattr(data, "keys"):
            writable = {
                key for key, field in self.fields.items() if not field.read_only
            }
            invalid = set(data.keys()) - writable
            if invalid:
                raise serializers.ValidationError(
                    {key: "Unknown or read-only field." for key in invalid}
                )
            if not data:
                raise serializers.ValidationError(
                    {"non_field_errors": ["No values supplied."]}
                )
        return super().to_internal_value(data)
